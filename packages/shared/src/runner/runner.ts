import { randomUUID } from "crypto";
import type { EventBus } from "../events/bus.js";
import type { WorkflowStore } from "../store/workflow-store.js";
import type { OutputStore } from "../store/output-store.js";
import type {
  ExecutionPlan,
  Task,
  TaskOutputChunk,
  TaskRunResult,
  WorkflowId,
} from "../types.js";

export interface TaskAttemptOutcome {
  ok: boolean;
  exitCode?: number;
  failureReason?: string;
  /**
   * Optional cleanup handle for long-running services that resolve `ok: true`
   * once ready while their process stays alive. Called on `requestStop`.
   */
  stop?: () => void | Promise<void>;
}

export type TaskAttemptExecutor = (
  workflowId: WorkflowId,
  task: Task,
  attempt: number,
  emitOutput: (stream: TaskOutputChunk["stream"], data: string) => void,
  signal: AbortSignal,
) => Promise<TaskAttemptOutcome>;

export interface RunnerOptions {
  /** Default max attempts per task before marking it failed (default: 3). */
  defaultMaxAttempts?: number;
  /** Clear previous logs for a workflowId when a new run starts (default: true). */
  clearLogsOnStart?: boolean;
}

interface ActiveWorkflow {
  runId: string;
  controller: AbortController;
  serviceStops: Array<() => void | Promise<void>>;
}

/**
 * Independent top-level Runner module (Orchestra's equivalent of kubelet).
 * Watches `plan:ready` on EventBus, executes each wave in order (parallel within
 * a wave), handles up to 3 built-in retries per task, supports immediate abort
 * via AbortSignal + service stop handles, resets logs per runId, writes output
 * to OutputStore, and emits lifecycle events.
 *
 * It never talks back to Scheduler.
 */
export class Runner {
  private unsubscribe?: () => void;
  private readonly defaultMaxAttempts: number;
  private readonly clearLogsOnStart: boolean;
  private active = new Map<WorkflowId, ActiveWorkflow>();

  constructor(
    private bus: EventBus,
    private workflowStore: WorkflowStore,
    private outputStore: OutputStore,
    private executor: TaskAttemptExecutor,
    options: RunnerOptions = {},
  ) {
    this.defaultMaxAttempts = options.defaultMaxAttempts ?? 3;
    this.clearLogsOnStart = options.clearLogsOnStart ?? true;
  }

  public start(): void {
    if (this.unsubscribe) return;
    this.unsubscribe = this.bus.on("plan:ready", ({ plan }) => {
      void this.runPlan(plan);
    });
  }

  public stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  public isRunning(workflowId: WorkflowId): boolean {
    return this.active.has(workflowId);
  }

  public requestStop(workflowId: WorkflowId): boolean {
    const entry = this.active.get(workflowId);
    if (!entry) return false;
    entry.controller.abort();
    for (const stopService of entry.serviceStops.splice(0)) {
      try {
        void stopService();
      } catch {
        // Best-effort cleanup for running services
      }
    }
    return true;
  }

  public async runPlan(
    plan: ExecutionPlan,
  ): Promise<Record<string, TaskRunResult>> {
    const workflowId = plan.workflowId;

    if (this.active.has(workflowId)) {
      return {};
    }

    const runId = randomUUID();
    const workflow = this.workflowStore.get(workflowId);
    if (!workflow) {
      this.bus.emit("workflow:finished", {
        workflowId,
        runId,
        status: "failed",
        failedTaskIds: [],
        results: {},
        ts: Date.now(),
      });
      return {};
    }

    if (this.clearLogsOnStart) {
      this.outputStore.clear(workflowId);
    }

    const controller = new AbortController();
    const entry: ActiveWorkflow = { runId, controller, serviceStops: [] };
    this.active.set(workflowId, entry);

    const taskMap = new Map(workflow.tasks.map((t) => [t.id, t]));
    const results: Record<string, TaskRunResult> = {};
    const failedTaskIds: string[] = [];
    const blockedTaskIds = new Set<string>();

    this.bus.emit("workflow:started", {
      workflowId,
      runId,
      plan,
      ts: Date.now(),
    });

    try {
      for (const wave of plan.waves) {
        if (controller.signal.aborted) {
          for (const taskId of wave.taskIds) {
            this.emitSkipped(workflowId, taskId, "Workflow stopped");
            results[taskId] = {
              workflowId,
              taskId,
              status: "stopped",
              attempts: 0,
              maxAttempts: this.getMaxAttempts(taskMap.get(taskId)),
              failureReason: "Workflow stopped",
            };
          }
          continue;
        }

        const runnable: Task[] = [];
        for (const taskId of wave.taskIds) {
          const task = taskMap.get(taskId);
          if (!task) continue;
          const failedParent = task.dependsOn.find(
            (p) => failedTaskIds.includes(p) || blockedTaskIds.has(p),
          );
          if (failedParent) {
            blockedTaskIds.add(taskId);
            this.emitSkipped(
              workflowId,
              taskId,
              `Dependency "${failedParent}" did not succeed`,
            );
            results[taskId] = {
              workflowId,
              taskId,
              status: "stopped",
              attempts: 0,
              maxAttempts: this.getMaxAttempts(task),
              failureReason: `Skipped: dependency "${failedParent}" failed`,
            };
            continue;
          }
          runnable.push(task);
        }

        const waveResults = await Promise.all(
          runnable.map((task) =>
            this.runTaskWithRetries(workflowId, runId, task, entry),
          ),
        );

        for (const result of waveResults) {
          results[result.taskId] = result;
          if (result.status === "failed") {
            failedTaskIds.push(result.taskId);
          }
        }
      }

      const status = controller.signal.aborted
        ? "stopped"
        : failedTaskIds.length > 0
          ? "failed"
          : "completed";

      this.bus.emit("workflow:finished", {
        workflowId,
        runId,
        status,
        failedTaskIds,
        results,
        ts: Date.now(),
      });

      return results;
    } finally {
      this.active.delete(workflowId);
    }
  }

  private async runTaskWithRetries(
    workflowId: WorkflowId,
    runId: string,
    task: Task,
    entry: ActiveWorkflow,
  ): Promise<TaskRunResult> {
    const signal = entry.controller.signal;
    const maxAttempts = this.getMaxAttempts(task);
    const startedAt = Date.now();
    let lastOutcome: TaskAttemptOutcome = {
      ok: false,
      failureReason: "Not started",
    };

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (signal.aborted) {
        const stoppedResult: TaskRunResult = {
          workflowId,
          taskId: task.id,
          status: "stopped",
          attempts: attempt - 1,
          maxAttempts,
          failureReason: "Workflow stopped",
          startedAt,
          finishedAt: Date.now(),
        };
        this.bus.emit("task:finished", stoppedResult);
        return stoppedResult;
      }

      this.bus.emit("task:attempt_started", {
        workflowId,
        taskId: task.id,
        taskName: task.name,
        attempt,
        maxAttempts,
        ts: Date.now(),
      });

      const emitOutput = (stream: TaskOutputChunk["stream"], data: string) => {
        const chunk: TaskOutputChunk = {
          workflowId,
          runId,
          taskId: task.id,
          attempt,
          stream,
          data,
          ts: Date.now(),
        };
        this.outputStore.append(chunk);
        this.bus.emit("task:output", chunk);
      };

      try {
        lastOutcome = await this.executor(
          workflowId,
          task,
          attempt,
          emitOutput,
          signal,
        );
      } catch (err) {
        lastOutcome = {
          ok: false,
          failureReason: err instanceof Error ? err.message : String(err),
        };
      }

      if (signal.aborted) {
        if (lastOutcome.stop) {
          try {
            void lastOutcome.stop();
          } catch {
            // Best-effort cleanup
          }
        }
        const stoppedResult: TaskRunResult = {
          workflowId,
          taskId: task.id,
          status: "stopped",
          attempts: attempt,
          maxAttempts,
          failureReason: "Workflow stopped",
          startedAt,
          finishedAt: Date.now(),
        };
        this.bus.emit("task:finished", stoppedResult);
        return stoppedResult;
      }

      if (lastOutcome.ok) {
        if (lastOutcome.stop) {
          entry.serviceStops.push(lastOutcome.stop);
        }
        const okResult: TaskRunResult = {
          workflowId,
          taskId: task.id,
          status: task.type === "service" ? "ready" : "completed",
          attempts: attempt,
          maxAttempts,
          exitCode: lastOutcome.exitCode ?? 0,
          startedAt,
          finishedAt: Date.now(),
        };
        this.bus.emit("task:finished", okResult);
        return okResult;
      }

      if (attempt < maxAttempts) {
        const reason = lastOutcome.failureReason ?? "Task attempt failed";
        emitOutput(
          "system",
          `Attempt ${attempt}/${maxAttempts} failed (${reason}). Retrying...`,
        );
        this.bus.emit("task:retrying", {
          workflowId,
          taskId: task.id,
          attempt,
          nextAttempt: attempt + 1,
          maxAttempts,
          reason,
          ts: Date.now(),
        });
      }
    }

    const failedResult: TaskRunResult = {
      workflowId,
      taskId: task.id,
      status: "failed",
      attempts: maxAttempts,
      maxAttempts,
      exitCode: lastOutcome.exitCode,
      failureReason: lastOutcome.failureReason ?? "Task failed after retries",
      startedAt,
      finishedAt: Date.now(),
    };
    this.bus.emit("task:finished", failedResult);
    return failedResult;
  }

  private getMaxAttempts(task?: Task): number {
    if (task?.retries !== undefined && task.retries >= 0) {
      return task.retries + 1;
    }
    return this.defaultMaxAttempts;
  }

  private emitSkipped(
    workflowId: WorkflowId,
    taskId: string,
    reason: string,
  ): void {
    this.bus.emit("task:skipped", {
      workflowId,
      taskId,
      reason,
      ts: Date.now(),
    });
  }
}
