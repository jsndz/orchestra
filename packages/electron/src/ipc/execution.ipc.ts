import { ipcMain } from "electron";
import {
  getActiveProcesses,
  getProcessTreeStats,
  stopActiveTask,
  type OrchestraEventName,
} from "../../../shared/dist/node.js";
import { orchestra } from "../orchestra.js";

const FORWARDED_EVENTS: OrchestraEventName[] = [
  "workflow:submitted",
  "plan:ready",
  "plan:failed",
  "workflow:started",
  "task:attempt_started",
  "task:output",
  "task:retrying",
  "task:finished",
  "task:skipped",
  "task:log",
  "workflow:finished",
];

function terminalIdFor(workflowId: string, taskId: string): string {
  return `${workflowId}:${taskId}`;
}

/**
 * Registers execution & read-only consumer IPC handlers backed by OrchestraRuntime.
 * Forwards both the raw workflowId-scoped watch-stream events and the UI channels
 * expected by the renderer hooks.
 */
export function registerExecutionIPC() {
  const unsubsBySender = new Map<number, Array<() => void>>();

  const ensureSubscribed = (wc: Electron.WebContents) => {
    const id = wc.id;
    if (unsubsBySender.has(id)) return;

    const send = (channel: string, data: unknown) => {
      if (!wc.isDestroyed()) {
        wc.send(channel, data);
      }
    };

    const unsubs: Array<() => void> = [];

    for (const eventName of FORWARDED_EVENTS) {
      unsubs.push(
        orchestra.bus.on(eventName, (payload) => {
          send(eventName, payload);
        }),
      );
    }

    // Bridge to current Execution UI channels
    unsubs.push(
      orchestra.bus.on("workflow:started", () => {
        send("global:state", "running");
      }),
      orchestra.bus.on("workflow:finished", (e) => {
        send("global:state", e.status);
      }),
      orchestra.bus.on("plan:failed", () => {
        send("global:state", "failed");
      }),
      orchestra.bus.on("task:attempt_started", (e) => {
        send("terminal:created", {
          terminalId: terminalIdFor(e.workflowId, e.taskId),
          name: e.taskName,
        });
        send("task:state", { taskId: e.taskId, status: "running" });
      }),
      orchestra.bus.on("task:output", (e) => {
        send("terminal:data", {
          type: e.stream === "stderr" ? "task_stderr" : "task_stdout",
          terminalId: terminalIdFor(e.workflowId, e.taskId),
          taskId: e.taskId,
          data: e.data,
        });
      }),
      orchestra.bus.on("task:finished", (e) => {
        send("task:state", {
          taskId: e.taskId,
          status: e.status,
          failureReason: e.failureReason,
        });
      }),
      orchestra.bus.on("task:skipped", (e) => {
        send("task:state", {
          taskId: e.taskId,
          status: "stopped",
          failureReason: e.reason,
        });
      }),
    );

    unsubsBySender.set(id, unsubs);
    wc.once("destroyed", () => {
      for (const off of unsubsBySender.get(id) ?? []) off();
      unsubsBySender.delete(id);
    });
  };

  ipcMain.handle("execution:start", async (event, workflowId?: string) => {
    ensureSubscribed(event.sender);
    const submitted = orchestra.submitDraft(workflowId);
    return { ok: true, workflowId: submitted.id };
  });

  ipcMain.handle("execution:stop", (_, workflowId?: string) => {
    if (workflowId) {
      return { ok: orchestra.runner.requestStop(workflowId) };
    }
    orchestra.stopAll();
    return { ok: true };
  });

  ipcMain.handle("task:stop", (_, taskId: string, workflowId?: string) => {
    return { ok: stopActiveTask(taskId, workflowId) };
  });

  ipcMain.handle("terminal:ready", () => {
    return { ok: true };
  });

  ipcMain.on("terminal:input", () => {
    // Non-interactive spawn runtime
  });

  ipcMain.on("terminal:resize", () => {
    // Non-interactive spawn runtime
  });

  ipcMain.handle("workflow:subscribe", (event) => {
    ensureSubscribed(event.sender);
    return { ok: true };
  });

  ipcMain.handle("workflow:list", () => orchestra.listWorkflows());

  ipcMain.handle("workflow:plan", (_, workflowId: string) =>
    orchestra.planStore.get(workflowId) ?? null,
  );

  ipcMain.handle(
    "workflow:logs",
    (_, { workflowId, taskId }: { workflowId: string; taskId?: string }) => {
      if (taskId) {
        return orchestra.outputStore.getTaskLogs(workflowId, taskId);
      }
      return orchestra.outputStore.getWorkflowLogs(workflowId);
    },
  );

  let resourcesInterval: NodeJS.Timeout | null = null;

  ipcMain.handle("task:resources:start", (event) => {
    const wc = event.sender;
    if (resourcesInterval) clearInterval(resourcesInterval);

    resourcesInterval = setInterval(async () => {
      if (wc.isDestroyed()) {
        if (resourcesInterval) clearInterval(resourcesInterval);
        resourcesInterval = null;
        return;
      }

      const procs = getActiveProcesses();
      const statsMap: Record<string, { cpu: number; memory: number }> = {};
      for (const proc of procs) {
        statsMap[proc.taskId] = await getProcessTreeStats(proc.pid);
      }
      wc.send("task:resources:update", statsMap);
    }, 1500);

    return { ok: true };
  });

  ipcMain.handle("task:resources:stop", () => {
    if (resourcesInterval) {
      clearInterval(resourcesInterval);
      resourcesInterval = null;
    }
    return { ok: true };
  });
}
