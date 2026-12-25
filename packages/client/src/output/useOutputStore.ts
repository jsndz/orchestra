import { create } from "zustand";
import type {
  ExecutionPlan,
  TaskOutputChunk,
  TaskRunResult,
  TaskStatus,
  WorkflowId,
  WorkflowStatus,
} from "@orchestra/shared";

export interface OutputTaskState {
  taskId: string;
  taskName: string;
  status: TaskStatus;
  attempt: number;
  maxAttempts: number;
  failureReason?: string;
}

export interface OutputWorkflowState {
  workflowId: WorkflowId;
  name: string;
  runId?: string;
  status: WorkflowStatus;
  plan?: ExecutionPlan;
  planError?: string;
  tasks: Record<string, OutputTaskState>;
  logs: Record<string, TaskOutputChunk[]>;
  failedTaskIds: string[];
  selectedTaskId: string | null;
}

interface OutputStoreState {
  workflows: Record<WorkflowId, OutputWorkflowState>;
  activeWorkflowId: WorkflowId | null;

  setActiveWorkflow: (workflowId: WorkflowId) => void;
  selectTask: (workflowId: WorkflowId, taskId: string | null) => void;

  upsertWorkflow: (workflowId: WorkflowId, name?: string) => void;
  setPlan: (workflowId: WorkflowId, plan: ExecutionPlan) => void;
  setPlanFailed: (workflowId: WorkflowId, reason: string) => void;
  markStarted: (workflowId: WorkflowId, runId: string, plan: ExecutionPlan) => void;
  markAttemptStarted: (
    workflowId: WorkflowId,
    taskId: string,
    taskName: string,
    attempt: number,
    maxAttempts: number,
  ) => void;
  appendOutput: (chunk: TaskOutputChunk) => void;
  hydrateLogs: (
    workflowId: WorkflowId,
    logs: Record<string, TaskOutputChunk[]>,
  ) => void;
  markRetrying: (workflowId: WorkflowId, taskId: string, nextAttempt: number, reason: string) => void;
  markTaskFinished: (result: TaskRunResult) => void;
  markTaskSkipped: (workflowId: WorkflowId, taskId: string, reason: string) => void;
  markWorkflowFinished: (
    workflowId: WorkflowId,
    runId: string,
    status: Extract<WorkflowStatus, "completed" | "failed" | "stopped">,
    failedTaskIds: string[],
    results: Record<string, TaskRunResult>,
  ) => void;
}

function emptyWorkflow(workflowId: WorkflowId, name?: string): OutputWorkflowState {
  return {
    workflowId,
    name: name || workflowId,
    status: "idle",
    tasks: {},
    logs: {},
    failedTaskIds: [],
    selectedTaskId: null,
  };
}

/**
 * Isolated Output UI store keyed by `workflowId`.
 * Subscribes only to the core watch stream — decoupled from editor/graph stores.
 */
export const useOutputStore = create<OutputStoreState>((set) => ({
  workflows: {},
  activeWorkflowId: null,

  setActiveWorkflow: (workflowId) => set({ activeWorkflowId: workflowId }),

  selectTask: (workflowId, taskId) =>
    set((s) => {
      const wf = s.workflows[workflowId] ?? emptyWorkflow(workflowId);
      return {
        workflows: {
          ...s.workflows,
          [workflowId]: { ...wf, selectedTaskId: taskId },
        },
      };
    }),

  upsertWorkflow: (workflowId, name) =>
    set((s) => {
      const existing = s.workflows[workflowId];
      const next = existing
        ? { ...existing, name: name ?? existing.name }
        : emptyWorkflow(workflowId, name);
      return {
        workflows: { ...s.workflows, [workflowId]: next },
        activeWorkflowId: s.activeWorkflowId ?? workflowId,
      };
    }),

  setPlan: (workflowId, plan) =>
    set((s) => {
      const wf = s.workflows[workflowId] ?? emptyWorkflow(workflowId);
      return {
        workflows: {
          ...s.workflows,
          [workflowId]: { ...wf, plan, planError: undefined },
        },
      };
    }),

  setPlanFailed: (workflowId, reason) =>
    set((s) => {
      const wf = s.workflows[workflowId] ?? emptyWorkflow(workflowId);
      return {
        workflows: {
          ...s.workflows,
          [workflowId]: { ...wf, status: "failed", planError: reason },
        },
      };
    }),

  markStarted: (workflowId, runId, plan) =>
    set((s) => {
      const wf = s.workflows[workflowId] ?? emptyWorkflow(workflowId);
      return {
        activeWorkflowId: s.activeWorkflowId ?? workflowId,
        workflows: {
          ...s.workflows,
          [workflowId]: {
            ...wf,
            runId,
            plan,
            planError: undefined,
            status: "running",
            tasks: {},
            logs: {},
            failedTaskIds: [],
            selectedTaskId: wf.selectedTaskId,
          },
        },
      };
    }),

  markAttemptStarted: (workflowId, taskId, taskName, attempt, maxAttempts) =>
    set((s) => {
      const wf = s.workflows[workflowId] ?? emptyWorkflow(workflowId);
      return {
        workflows: {
          ...s.workflows,
          [workflowId]: {
            ...wf,
            selectedTaskId: wf.selectedTaskId ?? taskId,
            tasks: {
              ...wf.tasks,
              [taskId]: {
                taskId,
                taskName,
                status: "running",
                attempt,
                maxAttempts,
              },
            },
          },
        },
      };
    }),

  appendOutput: (chunk) =>
    set((s) => {
      const wf = s.workflows[chunk.workflowId] ?? emptyWorkflow(chunk.workflowId);
      const existing = wf.logs[chunk.taskId] ?? [];
      return {
        workflows: {
          ...s.workflows,
          [chunk.workflowId]: {
            ...wf,
            logs: {
              ...wf.logs,
              [chunk.taskId]: [...existing, chunk],
            },
          },
        },
      };
    }),

  hydrateLogs: (workflowId, logs) =>
    set((s) => {
      const wf = s.workflows[workflowId] ?? emptyWorkflow(workflowId);
      return {
        workflows: {
          ...s.workflows,
          [workflowId]: { ...wf, logs },
        },
      };
    }),

  markRetrying: (workflowId, taskId, nextAttempt, reason) =>
    set((s) => {
      const wf = s.workflows[workflowId] ?? emptyWorkflow(workflowId);
      const task = wf.tasks[taskId];
      if (!task) return s;
      return {
        workflows: {
          ...s.workflows,
          [workflowId]: {
            ...wf,
            tasks: {
              ...wf.tasks,
              [taskId]: {
                ...task,
                attempt: nextAttempt,
                status: "starting",
                failureReason: reason,
              },
            },
          },
        },
      };
    }),

  markTaskFinished: (result) =>
    set((s) => {
      const wf = s.workflows[result.workflowId] ?? emptyWorkflow(result.workflowId);
      const prev = wf.tasks[result.taskId];
      return {
        workflows: {
          ...s.workflows,
          [result.workflowId]: {
            ...wf,
            tasks: {
              ...wf.tasks,
              [result.taskId]: {
                taskId: result.taskId,
                taskName: prev?.taskName ?? result.taskId,
                status: result.status,
                attempt: result.attempts,
                maxAttempts: result.maxAttempts,
                failureReason: result.failureReason,
              },
            },
          },
        },
      };
    }),

  markTaskSkipped: (workflowId, taskId, reason) =>
    set((s) => {
      const wf = s.workflows[workflowId] ?? emptyWorkflow(workflowId);
      const prev = wf.tasks[taskId];
      return {
        workflows: {
          ...s.workflows,
          [workflowId]: {
            ...wf,
            tasks: {
              ...wf.tasks,
              [taskId]: {
                taskId,
                taskName: prev?.taskName ?? taskId,
                status: "stopped",
                attempt: prev?.attempt ?? 0,
                maxAttempts: prev?.maxAttempts ?? 3,
                failureReason: reason,
              },
            },
          },
        },
      };
    }),

  markWorkflowFinished: (workflowId, runId, status, failedTaskIds, results) =>
    set((s) => {
      const wf = s.workflows[workflowId] ?? emptyWorkflow(workflowId);
      const nextTasks = { ...wf.tasks };
      for (const [taskId, res] of Object.entries(results)) {
        const prev = nextTasks[taskId];
        nextTasks[taskId] = {
          taskId,
          taskName: prev?.taskName ?? taskId,
          status: res.status,
          attempt: res.attempts,
          maxAttempts: res.maxAttempts,
          failureReason: res.failureReason,
        };
      }
      return {
        workflows: {
          ...s.workflows,
          [workflowId]: {
            ...wf,
            runId,
            status,
            failedTaskIds,
            tasks: nextTasks,
          },
        },
      };
    }),
}));
