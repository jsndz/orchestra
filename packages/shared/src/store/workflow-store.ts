import type { EventBus } from "../events/bus.js";
import type { Workflow, WorkflowId } from "../types.js";

export function validateWorkflow(workflow: Workflow): void {
  if (!workflow.id || workflow.id.trim().length === 0) {
    throw new Error("Workflow must have a non-empty id");
  }
  const label = workflow.name || workflow.id;
  const seenIds = new Set<string>();
  for (const task of workflow.tasks) {
    if (!task.id || task.id.trim().length === 0) {
      throw new Error(`Workflow "${label}" contains a task with an empty id`);
    }
    if (seenIds.has(task.id)) {
      throw new Error(
        `Workflow "${label}" contains duplicate task id "${task.id}"`,
      );
    }
    if (!task.command || task.command.trim().length === 0) {
      throw new Error(
        `Task "${task.name || task.id}" in workflow "${label}" must have a non-empty command`,
      );
    }
    seenIds.add(task.id);
  }
  for (const task of workflow.tasks) {
    for (const depId of task.dependsOn ?? []) {
      if (depId === task.id) {
        throw new Error(
          `Task "${task.name || task.id}" in workflow "${label}" cannot depend on itself`,
        );
      }
      if (!seenIds.has(depId)) {
        throw new Error(
          `Task "${task.name || task.id}" in workflow "${label}" depends on unknown task "${depId}"`,
        );
      }
    }
  }
}

export interface WorkflowStoreOptions {
  isWorkflowActive?: (workflowId: WorkflowId) => boolean;
}

export class WorkflowStore {
  private workflows = new Map<WorkflowId, Workflow>();
  private isWorkflowActive?: (workflowId: WorkflowId) => boolean;

  constructor(
    private bus: EventBus,
    options: WorkflowStoreOptions = {},
  ) {
    this.isWorkflowActive = options.isWorkflowActive;
  }

  public setActiveGuard(fn: (workflowId: WorkflowId) => boolean): void {
    this.isWorkflowActive = fn;
  }

  public submit(workflow: Workflow): Workflow {
    if (this.isWorkflowActive?.(workflow.id)) {
      const label = workflow.name || workflow.id;
      throw new Error(
        `Workflow "${label}" is currently running. Stop it before submitting a replacement.`,
      );
    }

    const cloned = structuredClone(workflow);
    for (const task of cloned.tasks) {
      task.dependsOn = Array.from(new Set(task.dependsOn ?? []));
    }
    validateWorkflow(cloned);

    this.workflows.set(cloned.id, cloned);
    this.bus.emit("workflow:submitted", {
      workflowId: cloned.id,
      workflow: cloned,
    });
    return cloned;
  }

  public get(workflowId: WorkflowId): Workflow | undefined {
    return this.workflows.get(workflowId);
  }

  public list(): Workflow[] {
    return Array.from(this.workflows.values());
  }

  public has(workflowId: WorkflowId): boolean {
    return this.workflows.has(workflowId);
  }

  public remove(workflowId: WorkflowId): boolean {
    return this.workflows.delete(workflowId);
  }
}
