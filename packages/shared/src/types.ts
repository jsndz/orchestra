export type TaskStatus =
  | "idle"
  | "starting"
  | "ready" // service is ready
  | "running"
  | "completed" // job completed
  | "failed"
  | "stopped"; // manually stopped

export type WorkflowStatus =
  | "idle"
  | "running"
  | "completed"
  | "failed"
  | "stopped";

export type ReadyWhen =
  | { kind: "exit" }
  | { kind: "port"; port: number }
  | { kind: "log"; match: string | RegExp; isRegex: boolean }
  | { kind: "http"; url: string; code?: number };

export type LogRule = {
  id: string;
  label: string;
  match: string | RegExp;
  isRegex: boolean;
  color?: string;
  enabled: boolean;
};

export interface Task {
  id: string;
  name: string;
  command: string;
  cwd: string;
  dependsOn: string[];
  type: "job" | "service";
  status: TaskStatus;
  ready?: ReadyWhen;
  failureReason?: string;
  logRules?: LogRule[];
  x?: number;
  y?: number;
  retries?: number;
  timeout?: number;
  env?: Record<string, string>;
  watch: boolean;
}

export interface Dependency {
  from: string;
  to: string;
}

export type StatusCounts = Record<TaskStatus, number>;

export type TaskRequest = {
  name: string;
  cwd: string;
  command: string;
  type: "job" | "service";
  ready?: ReadyWhen;
  logRules?: LogRule[];
  x?: number;
  y?: number;
  retries?: number;
  timeout?: number;
  env?: Record<string, string>;
  watch?: boolean;
};

export interface OrderResponse {
  success: boolean;
  order?: string[];
  cycle?: string;
}

export interface CycleResponse {
  hasCycle: boolean;
  cycle?: number[];
}

export interface ParallelLevel {
  level: number;
  tasks: string[];
}

export interface PathResponse {
  path?: string[];
  error?: string;
}

export type TerminalOpenEvent = {
  type: "terminal_open";
  terminalId: string;
  name: string;
  taskId: string;
};

export type TaskStartedEvent = {
  type: "task_started";
  terminalId: string;
  taskId: string;
  name: string;
  cwd: string;
  command: string;
};

export type TaskStdoutEvent = {
  type: "task_stdout";
  terminalId: string;
  taskId: string;
  data: string;
};

export type TaskStderrEvent = {
  type: "task_stderr";
  terminalId: string;
  taskId: string;
  data: string;
};

export type TaskFinishedEvent = {
  type: "task_finished";
  terminalId: string;
  taskId: string;
  status: "success" | "failed";
};

export type TaskStatusEvent = {
  type: "task_status";
  terminalId: string;
  taskId: string;
  status: TaskStatus;
};

export type Events =
  | TerminalOpenEvent
  | TaskStartedEvent
  | TaskStdoutEvent
  | TaskStderrEvent
  | TaskFinishedEvent
  | TaskStatusEvent;

export type TerminalUIState = {
  terminalId: string;
  taskId: string;
  status: "running" | "success" | "failed";
  name?: string;
  cwd?: string;
};

export type TerminalsState = Record<string, TerminalUIState>;

// ---------------------------------------------------------------------------
// Top-level workflow identity, planning, execution & output types
// ---------------------------------------------------------------------------

/**
 * Unique identifier for a workflow across all stores, events, and consumers.
 * Enables multiple concurrent workflows without collisions.
 */
export type WorkflowId = string;

/**
 * Immutable workflow submitted by Client or MCP.
 */
export interface Workflow {
  id: WorkflowId;
  name: string;
  workspacePath?: string;
  tasks: Task[];
  createdAt: number;
  metadata?: Record<string, unknown>;
}

/**
 * A single parallelizable wave inside a planned workflow execution.
 */
export interface ExecutionWave {
  level: number;
  taskIds: string[];
}

/**
 * Planned execution order computed once by Scheduler and saved in PlanStore.
 */
export interface ExecutionPlan {
  workflowId: WorkflowId;
  waves: ExecutionWave[];
  createdAt: number;
}

/**
 * Per-task execution summary produced by Runner.
 */
export interface TaskRunResult {
  workflowId: WorkflowId;
  taskId: string;
  status: TaskStatus;
  attempts: number;
  maxAttempts: number;
  exitCode?: number;
  failureReason?: string;
  startedAt?: number;
  finishedAt?: number;
}

/**
 * Output chunk tagged with workflow, task, and attempt number.
 */
export interface TaskOutputChunk {
  workflowId: WorkflowId;
  runId?: string;
  taskId: string;
  attempt: number;
  stream: "stdout" | "stderr" | "system";
  data: string;
  ts: number;
}

/**
 * Read-only view of a workflow's execution state for consumers (Output UI, MCP, CLI).
 */
export interface WorkflowExecutionSnapshot {
  workflowId: WorkflowId;
  name: string;
  status: WorkflowStatus;
  plan?: ExecutionPlan;
  tasks: Record<string, TaskRunResult>;
  failedTaskIds: string[];
  startedAt?: number;
  finishedAt?: number;
}
