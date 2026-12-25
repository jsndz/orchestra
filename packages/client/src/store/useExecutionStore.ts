import { create } from "zustand";
import { TaskStatus } from "@/types";

export type GlobalRunState = "idle" | "running" | "completed" | "failed" | "stopped";

interface ExecutionStore {
  globalState: GlobalRunState;
  taskStates: Record<string, { state: TaskStatus; reason?: string }>;
  startedAt: number | null;
  setGlobalState: (state: GlobalRunState) => void;
  setTaskState: (taskId: string, state: TaskStatus, reason?: string) => void;
  resetExecutionState: () => void;
}

export const useExecutionStore = create<ExecutionStore>((set) => ({
  globalState: "idle",
  taskStates: {},
  startedAt: null,
  setGlobalState: (globalState) =>
    set((s) => ({
      globalState,
      startedAt:
        globalState === "running"
          ? s.startedAt ?? Date.now()
          : globalState === "idle"
            ? null
            : s.startedAt,
    })),
  setTaskState: (taskId, state, reason) =>
    set((s) => ({
      taskStates: {
        ...s.taskStates,
        [taskId]: { state, reason },
      },
    })),
  resetExecutionState: () =>
    set({
      globalState: "idle",
      taskStates: {},
      startedAt: null,
    }),
}));
