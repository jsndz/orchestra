import { spawn } from "node:child_process";
import type { TaskAttemptExecutor } from "../runner/runner.js";
import { killProcessTree } from "../system/ports.js";
import { pollHttp, pollPort } from "./readiness.js";

export interface ActiveProcessInfo {
  workflowId: string;
  taskId: string;
  pid: number;
  kill: () => void;
}

const activeProcesses = new Map<string, ActiveProcessInfo>();

function processKey(workflowId: string, taskId: string): string {
  return `${workflowId}:${taskId}`;
}

export function getActiveProcesses(workflowId?: string): ActiveProcessInfo[] {
  const all = Array.from(activeProcesses.values());
  return workflowId ? all.filter((p) => p.workflowId === workflowId) : all;
}

export function stopActiveTask(taskId: string, workflowId?: string): boolean {
  let stopped = false;
  for (const [key, proc] of activeProcesses.entries()) {
    if (proc.taskId === taskId && (!workflowId || proc.workflowId === workflowId)) {
      proc.kill();
      activeProcesses.delete(key);
      stopped = true;
    }
  }
  return stopped;
}

/**
 * Real child-process executor implementing `TaskAttemptExecutor`.
 * - Streams stdout/stderr into OutputStore + EventBus
 * - Supports `ready` probes (`port`, `http`, `log`, `exit`)
 * - Enforces `task.timeout` (in seconds) when > 0
 * - Tracks active PIDs for resource stats & single-task stopping
 * - Kills process trees on AbortSignal and returns a `stop()` handle for services
 */
export const processExecutor: TaskAttemptExecutor = async (
  workflowId,
  task,
  _attempt,
  emitOutput,
  signal,
) => {
  const timeoutMs = task.timeout && task.timeout > 0 ? task.timeout * 1000 : 30_000;
  const ready = task.ready;
  const isService = task.type === "service";
  const key = processKey(workflowId, task.id);

  return new Promise((resolve) => {
    const child = spawn(task.command, {
      cwd: task.cwd || process.cwd(),
      env: { ...process.env, ...task.env },
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
    });

    const probeController = new AbortController();
    let settled = false;
    let logBuffer = "";
    let timeoutId: NodeJS.Timeout | undefined;

    const killChild = () => {
      activeProcesses.delete(key);
      if (child.pid) {
        void killProcessTree(child.pid).catch(() => {
          try {
            child.kill("SIGKILL");
          } catch {
            // Process may have already exited
          }
        });
      }
    };

    if (child.pid) {
      activeProcesses.set(key, {
        workflowId,
        taskId: task.id,
        pid: child.pid,
        kill: killChild,
      });
    }

    const finish = (outcome: Parameters<typeof resolve>[0]) => {
      if (settled) return;
      settled = true;
      probeController.abort();
      if (timeoutId) clearTimeout(timeoutId);
      signal.removeEventListener("abort", onAbort);
      resolve(outcome);
    };

    const onAbort = () => {
      killChild();
      finish({ ok: false, failureReason: "Workflow stopped" });
    };

    signal.addEventListener("abort", onAbort, { once: true });

    if (task.timeout && task.timeout > 0) {
      timeoutId = setTimeout(() => {
        killChild();
        finish({
          ok: false,
          failureReason: `Task timed out after ${task.timeout}s`,
        });
      }, timeoutMs);
    }

    const markReady = () => {
      finish({
        ok: true,
        exitCode: 0,
        stop: isService ? () => killChild() : undefined,
      });
    };

    const handleChunk = (stream: "stdout" | "stderr", buf: Buffer) => {
      const text = buf.toString();
      emitOutput(stream, text);

      if (ready?.kind === "log" && !settled) {
        logBuffer += text;
        const matched = ready.isRegex
          ? (ready.match instanceof RegExp
              ? ready.match
              : new RegExp(ready.match)
            ).test(logBuffer)
          : logBuffer.includes(String(ready.match));
        if (matched) {
          markReady();
        }
      }
    };

    child.stdout?.on("data", (buf: Buffer) => handleChunk("stdout", buf));
    child.stderr?.on("data", (buf: Buffer) => handleChunk("stderr", buf));

    child.on("error", (err) => {
      activeProcesses.delete(key);
      finish({ ok: false, failureReason: err.message });
    });

    child.on("close", (code) => {
      activeProcesses.delete(key);
      const exitCode = code ?? 1;
      finish({
        ok: exitCode === 0,
        exitCode,
        failureReason:
          exitCode === 0 ? undefined : `Process exited with code ${exitCode}`,
      });
    });

    if (ready?.kind === "port") {
      pollPort(ready.port, timeoutMs, probeController.signal)
        .then(() => {
          if (isService) markReady();
        })
        .catch((err) => {
          if (!settled) {
            killChild();
            finish({
              ok: false,
              failureReason: err instanceof Error ? err.message : String(err),
            });
          }
        });
    } else if (ready?.kind === "http") {
      pollHttp(ready.url, ready.code ?? 200, timeoutMs, probeController.signal)
        .then(() => {
          if (isService) markReady();
        })
        .catch((err) => {
          if (!settled) {
            killChild();
            finish({
              ok: false,
              failureReason: err instanceof Error ? err.message : String(err),
            });
          }
        });
    } else if (isService && ready?.kind !== "log") {
      markReady();
    }
  });
};
