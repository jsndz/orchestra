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
  "draft:updated": {
    workflowId: WorkflowId;
    name: string;
    taskCount: number;
  };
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

export class EventBus {
  private emitter = new EventEmitter();

  public emit<K extends OrchestraEventName>(
    event: K,
    payload: OrchestraEvents[K],
  ): void {
    queueMicrotask(() => {
      this.emitter.emit(event, payload);
    });
  }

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
