import { EventEmitter } from "events";
import type {
  ExecutionPlan,
  TaskOutputChunk,
  TaskRunResult,
  TaskStatus,
  Workflow,
  WorkflowId,
  WorkflowStatus,
} from "../types.js";

export interface OrchestraEvents {
  // --- Canonical top-level one-way watch stream (workflowId-scoped) ---
  "workflow:submitted": {
    workflowId: WorkflowId;
    workflow: Workflow;
  };
  "plan:ready": {
    workflowId: WorkflowId;
    plan: ExecutionPlan;
  };
  "plan:failed": {
    workflowId: WorkflowId;
    reason: string;
  };
  "workflow:started": {
    workflowId: WorkflowId;
    runId: string;
    plan: ExecutionPlan;
    ts: number;
  };
  "task:attempt_started": {
    workflowId: WorkflowId;
    taskId: string;
    taskName: string;
    attempt: number;
    maxAttempts: number;
    ts: number;
  };
  "task:output": TaskOutputChunk;
  "task:retrying": {
    workflowId: WorkflowId;
    taskId: string;
    attempt: number;
    nextAttempt: number;
    maxAttempts: number;
    reason: string;
    ts: number;
  };
  "task:finished": TaskRunResult;
  "task:skipped": {
    workflowId: WorkflowId;
    taskId: string;
    reason: string;
    ts: number;
  };
  "workflow:finished": {
    workflowId: WorkflowId;
    runId: string;
    status: Extract<WorkflowStatus, "completed" | "failed" | "stopped">;
    failedTaskIds: string[];
    results: Record<string, TaskRunResult>;
    ts: number;
  };

  // --- Low-level process / runtime events ---
  "process:started": { taskId: string; terminalId: string; name: string };
  "process:output": { taskId: string; terminalId: string; data: string };
  "process:exited": { taskId: string; terminalId: string; exitCode: number };
  "task:status": { taskId: string; status: TaskStatus; failureReason?: string };
  "task:error": { taskId: string; errorMessage: string };
  "task:log": {
    taskId: string;
    message: string;
    ts: number;
    color?: string;
    ruleId?: string;
    label?: string;
  };
  "workflow:status": { status: WorkflowStatus };
  "file:changed": { taskId: string };
}

export type OrchestraEventName = keyof OrchestraEvents;
export type EventHandler<K extends OrchestraEventName> = (
  payload: OrchestraEvents[K],
) => void;

/**
 * Typed in-process pub/sub event bus (similar to Kubernetes's watch stream).
 * Producers publish events without knowing which consumers subscribe.
 */
export class EventBus {
  private emitter = new EventEmitter();

  /**
   * Emits an event asynchronously via microtask so every subscriber observes
   * causal event ordering (e.g. workflow:submitted -> plan:ready -> workflow:started)
   * regardless of listener registration order.
   */
  public emit<K extends OrchestraEventName>(
    event: K,
    payload: OrchestraEvents[K],
  ): void {
    queueMicrotask(() => {
      this.emitter.emit(event, payload);
    });
  }

  /**
   * Synchronous emit for low-level callers that need immediate inline dispatch.
   */
  public emitSync<K extends OrchestraEventName>(
    event: K,
    payload: OrchestraEvents[K],
  ): void {
    this.emitter.emit(event, payload);
  }

  public on<K extends OrchestraEventName>(
    event: K,
    handler: EventHandler<K>,
  ): () => void {
    this.emitter.on(event, handler);
    return () => this.off(event, handler);
  }

  public once<K extends OrchestraEventName>(
    event: K,
    handler: EventHandler<K>,
  ): () => void {
    this.emitter.once(event, handler);
    return () => this.off(event, handler);
  }

  public off<K extends OrchestraEventName>(
    event: K,
    handler: EventHandler<K>,
  ): void {
    this.emitter.off(event, handler);
  }

  public removeAllListeners(): void {
    this.emitter.removeAllListeners();
  }
}
