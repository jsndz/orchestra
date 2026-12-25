import type { EventBus } from "../events/bus.js";
import type { Workflow, WorkflowId } from "../types.js";

/**
 * Validates a Workflow before it enters the store.
 * Single source of truth for dependencies is `task.dependsOn`.
 * Throws a descriptive Error on invalid input.
 */
export function validateWorkflow(workflow: Workflow): void {
  if (!workflow.id || workflow.id.trim().length === 0) {
    throw new Error("Workflow must have a non-empty id");
  }
  const seenIds = new Set<string>();
  for (const task of workflow.tasks) {
    if (!task.id || task.id.trim().length === 0) {
      throw new Error(`Workflow "${workflow.id}" contains a task with an empty id`);
    }
    if (seenIds.has(task.id)) {
      throw new Error(
        `Workflow "${workflow.id}" contains duplicate task id "${task.id}"`,
      );
    }
    if (!task.command || task.command.trim().length === 0) {
      throw new Error(
        `Task "${task.id}" in workflow "${workflow.id}" must have a non-empty command`,
      );
    }
    seenIds.add(task.id);
  }
  for (const task of workflow.tasks) {
    for (const depId of task.dependsOn ?? []) {
      if (depId === task.id) {
        throw new Error(
          `Task "${task.id}" in workflow "${workflow.id}" cannot depend on itself`,
        );
      }
      if (!seenIds.has(depId)) {
        throw new Error(
          `Task "${task.id}" in workflow "${workflow.id}" depends on unknown task "${depId}"`,
        );
      }
    }
  }
}

export interface WorkflowStoreOptions {
  /**
   * Optional predicate checked before overwriting an existing workflowId.
   * When wired to `runner.isRunning`, prevents corrupting active runs.
   */
  isWorkflowActive?: (workflowId: WorkflowId) => boolean;
}

/**
 * Stores immutable workflows keyed by `workflowId` and announces submissions
 * on the shared EventBus.
 */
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
      throw new Error(
        `Workflow "${workflow.id}" is currently running. Stop it before submitting a replacement.`,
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
