import type { ExecutionPlan, WorkflowId } from "../types.js";

export class PlanStore {
  private plans = new Map<WorkflowId, ExecutionPlan>();

  public save(plan: ExecutionPlan): ExecutionPlan {
    this.plans.set(plan.workflowId, plan);
    return plan;
  }

  public get(workflowId: WorkflowId): ExecutionPlan | undefined {
    return this.plans.get(workflowId);
  }

  public list(): ExecutionPlan[] {
    return Array.from(this.plans.values());
  }

  public remove(workflowId: WorkflowId): boolean {
    return this.plans.delete(workflowId);
  }
}
