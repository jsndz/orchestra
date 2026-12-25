import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  EventBus,
  TaskLogger,
  type Task,
} from "../packages/shared/dist/node.js";

test("TaskLogger subscribes to task:output on EventBus and writes workflowId-scoped logs", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "orchestra-log-test-"));
  const bus = new EventBus();
  const logger = new TaskLogger();
  const emittedLogs: Array<{ taskId: string; message: string; label?: string }> = [];

  const task: Task = {
    id: "api",
    name: "api",
    command: "node server.js",
    cwd: tmpDir,
    dependsOn: [],
    type: "service",
    status: "idle",
    logRules: [
      {
        id: "ready",
        label: "READY",
        match: "Listening on",
        isRegex: false,
        color: "#22c55e",
        enabled: true,
      },
    ],
    watch: false,
  };

  bus.on("task:log", (e) => emittedLogs.push(e));
  const detach = logger.attach(bus, (wfId, taskId) =>
    wfId === "wf-1" && taskId === "api" ? task : undefined,
  );

  bus.emitSync("task:attempt_started", {
    workflowId: "wf-1",
    taskId: "api",
    taskName: "api",
    attempt: 1,
    maxAttempts: 3,
    ts: Date.now(),
  });

  bus.emitSync("task:output", {
    workflowId: "wf-1",
    runId: "run-1",
    taskId: "api",
    attempt: 1,
    stream: "stdout",
    data: "booting...\nListening on :8080\n",
    ts: Date.now(),
  });

  // Allow microtask-queued task:log emissions to flush
  await new Promise((r) => queueMicrotask(() => queueMicrotask(r)));

  detach();

  const logFile = path.join(tmpDir, ".orchestra-logs", "api.log");
  assert.ok(fs.existsSync(logFile));
  const content = fs.readFileSync(logFile, "utf-8");
  assert.ok(content.includes("Listening on :8080"));
  assert.strictEqual(emittedLogs.length, 2);
  assert.ok(emittedLogs.some((l) => l.label === "READY" && l.message === "Listening on :8080"));

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
