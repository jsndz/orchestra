import type { TaskOutputChunk, WorkflowId } from "../types.js";

export interface OutputStoreOptions {
  /** Maximum number of chunks retained per (workflowId, taskId). Default: 10,000. */
  maxChunksPerTask?: number;
}

/**
 * Bounded append-only output store keyed by (workflowId, taskId).
 * Lets live UIs and late-joining consumers (MCP, detached Output UI, CLI)
 * read/replay output without coupling to Runner.
 */
export class OutputStore {
  private logs = new Map<WorkflowId, Map<string, TaskOutputChunk[]>>();
  private readonly maxChunksPerTask: number;

  constructor(options: OutputStoreOptions = {}) {
    this.maxChunksPerTask = options.maxChunksPerTask ?? 10_000;
  }

  public append(chunk: TaskOutputChunk): void {
    let byTask = this.logs.get(chunk.workflowId);
    if (!byTask) {
      byTask = new Map();
      this.logs.set(chunk.workflowId, byTask);
    }
    let chunks = byTask.get(chunk.taskId);
    if (!chunks) {
      chunks = [];
      byTask.set(chunk.taskId, chunks);
    }
    chunks.push(chunk);
    if (chunks.length > this.maxChunksPerTask) {
      chunks.splice(0, chunks.length - this.maxChunksPerTask);
    }
  }

  public getTaskLogs(
    workflowId: WorkflowId,
    taskId: string,
  ): TaskOutputChunk[] {
    return [...(this.logs.get(workflowId)?.get(taskId) ?? [])];
  }

  public getWorkflowLogs(
    workflowId: WorkflowId,
  ): Record<string, TaskOutputChunk[]> {
    const byTask = this.logs.get(workflowId);
    if (!byTask) return {};
    const out: Record<string, TaskOutputChunk[]> = {};
    for (const [taskId, chunks] of byTask.entries()) {
      out[taskId] = [...chunks];
    }
    return out;
  }

  public clear(workflowId: WorkflowId): void {
    this.logs.delete(workflowId);
  }

  public remove(workflowId: WorkflowId): boolean {
    return this.logs.delete(workflowId);
  }
}
