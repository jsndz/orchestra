import { randomUUID } from "node:crypto";
import {
  EventBus,
  FileWatcher,
  OutputStore,
  PlanStore,
  Runner,
  Scheduler,
  TaskLogger,
  WorkflowStore,
  dependenciesFromTasks,
  processExecutor,
  type Dependency,
  type Task,
  type Workflow,
  type WorkflowId,
} from "../../shared/dist/node.js";

export interface DraftWorkflow {
  id: WorkflowId;
  name: string;
  workspacePath?: string;
  tasks: Task[];
  dependencies: Dependency[];
}

export class OrchestraRuntime {
  public readonly bus = new EventBus();
  public readonly workflowStore = new WorkflowStore(this.bus);
  public readonly planStore = new PlanStore();
  public readonly outputStore = new OutputStore();
  public readonly scheduler = new Scheduler(this.bus, this.planStore);
  public readonly runner = new Runner(
    this.bus,
    this.workflowStore,
    this.outputStore,
    processExecutor,
  );
  public readonly logger = new TaskLogger();

  private drafts = new Map<WorkflowId, DraftWorkflow>();
  private activeDraftId: WorkflowId = "";
  private watchers = new Map<WorkflowId, FileWatcher[]>();
  private detachLogger: () => void;

  constructor() {
    this.workflowStore.setActiveGuard((id) => this.runner.isRunning(id));
    this.detachLogger = this.logger.attach(this.bus, (workflowId, taskId) => {
      const wf = this.workflowStore.get(workflowId);
      return wf?.tasks.find((t) => t.id === taskId);
    });

    this.bus.on("workflow:submitted", ({ workflow }) => {
      this.syncWatchers(workflow);
    });
    this.bus.on("workflow:finished", ({ workflowId, status }) => {
      if (status === "stopped") {
        this.stopWatchers(workflowId);
      }
    });

    this.scheduler.start();
    this.runner.start();
  }

  public getActiveId(): WorkflowId {
    return this.activeDraftId;
  }

  public setActiveId(id: WorkflowId): DraftWorkflow {
    this.activeDraftId = id;
    return this.getDraft(id);
  }

  public getDraft(id?: WorkflowId): DraftWorkflow {
    const key = id || this.activeDraftId;
    let draft = this.drafts.get(key);
    if (!draft) {
      const wf = this.workflowStore.get(key);
      if (wf) {
        draft = {
          id: wf.id,
          name: wf.name,
          workspacePath: wf.workspacePath,
          tasks: wf.tasks.map((t) => ({ ...t })),
          dependencies: dependenciesFromTasks(wf.tasks),
        };
      } else {
        draft = { id: key, name: key, tasks: [], dependencies: [] };
      }
      this.drafts.set(key, draft);
    }
    return draft;
  }

  public listWorkflows() {
    const ids = new Set<string>([
      ...this.drafts.keys(),
      ...this.workflowStore.list().map((w) => w.id),
    ]);
    return Array.from(ids).map((id) => {
      const wf = this.workflowStore.get(id);
      const draft = this.drafts.get(id);
      return {
        id,
        path: wf?.workspacePath ?? draft?.workspacePath ?? id,
        name: wf?.name ?? draft?.name ?? id,
        workspacePath: wf?.workspacePath ?? draft?.workspacePath,
        active: id === this.activeDraftId,
        taskCount: wf?.tasks.length ?? draft?.tasks.length ?? 0,
        running: this.runner.isRunning(id),
        hasPlan: Boolean(this.planStore.get(id)),
      };
    });
  }

  public emitDraftUpdated(draft: DraftWorkflow): void {
    this.bus.emit("draft:updated", {
      workflowId: draft.id,
      name: draft.name,
      taskCount: draft.tasks.length,
    });
  }

  public createDraft(
    name: string,
    workspacePath?: string,
    id?: WorkflowId,
  ): DraftWorkflow {
    const key = id || name;
    const draft: DraftWorkflow = {
      id: key,
      name,
      workspacePath,
      tasks: [],
      dependencies: [],
    };
    this.drafts.set(key, draft);
    this.activeDraftId = key;
    this.emitDraftUpdated(draft);
    return draft;
  }

  public submitDraft(id?: WorkflowId): Workflow {
    const draft = this.getDraft(id);
    if (!draft.id || draft.id.trim().length === 0) {
      const oldKey = draft.id;
      const newId = randomUUID();
      draft.id = newId;
      if (!draft.name || draft.name.trim().length === 0) {
        draft.name = "untitled-workflow";
      }
      if (this.drafts.get(oldKey) === draft) {
        this.drafts.delete(oldKey);
      }
      this.drafts.set(newId, draft);
      if (!this.activeDraftId) {
        this.activeDraftId = newId;
      }
    }
    const depsByTarget = new Map<string, string[]>();
    for (const dep of draft.dependencies) {
      const list = depsByTarget.get(dep.to) ?? [];
      list.push(dep.from);
      depsByTarget.set(dep.to, list);
    }
    const tasks: Task[] = draft.tasks.map((t) => ({
      ...t,
      dependsOn: Array.from(
        new Set([...(t.dependsOn ?? []), ...(depsByTarget.get(t.id) ?? [])]),
      ),
    }));
    const workflow: Workflow = {
      id: draft.id,
      name: draft.name,
      workspacePath: draft.workspacePath,
      tasks,
      createdAt: Date.now(),
    };
    return this.workflowStore.submit(workflow);
  }

  public submitWorkflow(workflow: Workflow): Workflow {
    const submitted = this.workflowStore.submit(workflow);
    const draft: DraftWorkflow = {
      id: submitted.id,
      name: submitted.name,
      workspacePath: submitted.workspacePath,
      tasks: submitted.tasks.map((t) => ({ ...t })),
      dependencies: dependenciesFromTasks(submitted.tasks),
    };
    this.drafts.set(submitted.id, draft);
    if (!this.activeDraftId) {
      this.activeDraftId = submitted.id;
    }
    this.emitDraftUpdated(draft);
    return submitted;
  }

  public stopAll(): void {
    for (const wf of this.workflowStore.list()) {
      this.stopWatchers(wf.id);
      this.runner.requestStop(wf.id);
    }
    this.detachLogger();
  }

  private syncWatchers(workflow: Workflow): void {
    this.stopWatchers(workflow.id);
    const list: FileWatcher[] = [];
    for (const task of workflow.tasks) {
      if (!task.watch || !task.cwd) continue;
      const watcher = new FileWatcher(task.cwd, () => {
        if (!this.runner.isRunning(workflow.id)) {
          this.workflowStore.submit({ ...workflow, createdAt: Date.now() });
        }
      });
      watcher.start();
      list.push(watcher);
    }
    if (list.length > 0) {
      this.watchers.set(workflow.id, list);
    }
  }

  private stopWatchers(workflowId: WorkflowId): void {
    const list = this.watchers.get(workflowId);
    if (!list) return;
    for (const w of list) {
      void w.close();
    }
    this.watchers.delete(workflowId);
  }
}

export const orchestra = new OrchestraRuntime();
