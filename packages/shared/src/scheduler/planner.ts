import type { EventBus } from "../events/bus.js";
import type { PlanStore } from "../store/plan-store.js";
import type { ExecutionPlan, Workflow } from "../types.js";
import {
  dependenciesFromTasks,
  detectCycle,
  parallelExecution,
} from "../workflow/graph.js";

/**
 * Independent top-level Scheduler module.
 * Watches `workflow:submitted` on EventBus, computes parallel execution waves
 * from the DAG, saves the ExecutionPlan in PlanStore, and emits `plan:ready`
 * (or `plan:failed` if a cycle is detected).
 *
 * It never listens to Runner events.
 */
export class Scheduler {
  private unsubscribe?: () => void;

  constructor(
    private bus: EventBus,
    private planStore: PlanStore,
  ) {}

  public start(): void {
    if (this.unsubscribe) return;
    this.unsubscribe = this.bus.on("workflow:submitted", ({ workflow }) => {
      this.schedule(workflow);
    });
  }

  public stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  public schedule(workflow: Workflow): ExecutionPlan | null {
    const dependencies = dependenciesFromTasks(workflow.tasks);
    const result = parallelExecution(dependencies, workflow.tasks);

    if (!result.ok || !result.levels) {
      const cycleIds = detectCycle(dependencies, workflow.tasks);
      const taskMap = new Map(workflow.tasks.map((t) => [t.id, t.name]));
      const cycle = cycleIds.map((id) => taskMap.get(id) ?? id).join(" -> ");
      this.bus.emit("plan:failed", {
        workflowId: workflow.id,
        reason: cycle
          ? `Dependency cycle detected: ${cycle}`
          : "Failed to compute valid execution plan",
      });
      return null;
    }

    const waves = result.levels.map((tasks, level) => ({
      level,
      taskIds: tasks.map((t) => t.id),
    }));

    const plan: ExecutionPlan = {
      workflowId: workflow.id,
      waves,
      createdAt: Date.now(),
    };

    this.planStore.save(plan);
    this.bus.emit("plan:ready", {
      workflowId: workflow.id,
      plan,
    });
    return plan;
  }
}
