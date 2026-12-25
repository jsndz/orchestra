import {
  EventBus,
  FileWatcher,
  OutputStore,
  PlanStore,
  Runner,
  Scheduler,
  TaskLogger,
  WorkflowStore,
  processExecutor,
  type Dependency,
  type Task,
  type Workflow,
  type WorkflowId,
} from "../../shared/dist/node.js";

/**
 * Draft state for UI/IPC authoring before submitting a workflow to execution.
 */
export interface DraftWorkflow {
  id: WorkflowId;
  name: string;
  workspacePath?: string;
  tasks: Task[];
  dependencies: Dependency[];
}

/**
 * Single composition root for the Electron main process.
 * Wires the independent top-level modules via EventBus without coupling them.
 */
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
  private activeDraftId: WorkflowId = "default";
  private watchers = new Map<WorkflowId, FileWatcher[]>();
  private detachLogger: () => void;

  constructor() {
    this.workflowStore.setActiveGuard((id) => this.runner.isRunning(id));
    this.detachLogger = this.logger.attach(this.bus, (workflowId, taskId) => {
      const wf = this.workflowStore.get(workflowId);
      return wf?.tasks.find((t) => t.id === taskId);
    });

    // Attach/detach file watchers for tasks with watch: true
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
    this.drafts.set("default", {
      id: "default",
      name: "default",
      tasks: [],
      dependencies: [],
    });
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
      draft = { id: key, name: key, tasks: [], dependencies: [] };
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

  public submitDraft(id?: WorkflowId): Workflow {
    const draft = this.getDraft(id);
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
    return this.workflowStore.submit(workflow);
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
