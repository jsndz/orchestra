import test from "node:test";
import assert from "node:assert";
import {
  EventBus,
  OutputStore,
  PlanStore,
  Runner,
  Scheduler,
  WorkflowStore,
  type Task,
  type Workflow,
} from "../packages/shared/dist/node.js";

function makeTask(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id,
    name: id,
    command: `echo ${id}`,
    cwd: ".",
    dependsOn: [],
    type: "job",
    status: "idle",
    watch: false,
    ...overrides,
  };
}

function createCoreSystem(
  executor: ConstructorParameters<typeof Runner>[3],
  outputOptions?: ConstructorParameters<typeof OutputStore>[0],
) {
  const bus = new EventBus();
  const workflowStore = new WorkflowStore(bus);
  const planStore = new PlanStore();
  const outputStore = new OutputStore(outputOptions);
  const scheduler = new Scheduler(bus, planStore);
  const runner = new Runner(bus, workflowStore, outputStore, executor);
  workflowStore.setActiveGuard((id) => runner.isRunning(id));
  scheduler.start();
  runner.start();
  return { bus, workflowStore, planStore, outputStore, scheduler, runner };
}

test("top-level modules emit events in causal order even when observer subscribes after start()", async () => {
  const events: string[] = [];
  const { bus, workflowStore, planStore, outputStore } = createCoreSystem(
    async (_wfId, task, attempt, emitOutput) => {
      emitOutput("stdout", `ran ${task.id} attempt ${attempt}\n`);
      return { ok: true, exitCode: 0 };
    },
  );

  // Registered AFTER scheduler.start() & runner.start()
  bus.on("workflow:submitted", (e) => events.push(`submitted:${e.workflowId}`));
  bus.on("plan:ready", (e) => events.push(`plan:${e.workflowId}`));
  bus.on("workflow:started", (e) => events.push(`started:${e.workflowId}`));

  const finished = new Promise<{ status: string; runId: string; failedTaskIds: string[] }>(
    (resolve) => {
      bus.on("workflow:finished", (e) => {
        events.push(`finished:${e.workflowId}:${e.status}`);
        resolve({ status: e.status, runId: e.runId, failedTaskIds: e.failedTaskIds });
      });
    },
  );

  const def: Workflow = {
    id: "wf-1",
    name: "demo",
    tasks: [
      makeTask("build"),
      makeTask("lint"),
      makeTask("test", { dependsOn: ["build", "lint"] }),
    ],
    createdAt: Date.now(),
  };

  workflowStore.submit(def);
  const result = await finished;

  assert.strictEqual(result.status, "completed");
  assert.ok(result.runId.length > 0);
  assert.deepStrictEqual(result.failedTaskIds, []);
  assert.deepStrictEqual(events, [
    "submitted:wf-1",
    "plan:wf-1",
    "started:wf-1",
    "finished:wf-1:completed",
  ]);

  const plan = planStore.get("wf-1");
  assert.ok(plan);
  assert.strictEqual(plan.waves.length, 2);
  assert.deepStrictEqual(plan.waves[0].taskIds.sort(), ["build", "lint"]);
  assert.deepStrictEqual(plan.waves[1].taskIds, ["test"]);

  const logs = outputStore.getTaskLogs("wf-1", "test");
  assert.strictEqual(logs.length, 1);
  assert.strictEqual(logs[0].data, "ran test attempt 1\n");
  assert.strictEqual(logs[0].runId, result.runId);
});

test("task.dependsOn is deduplicated and caller mutation is isolated", async () => {
  const { bus, workflowStore, planStore } = createCoreSystem(async () => ({
    ok: true,
    exitCode: 0,
  }));

  const finished = new Promise<string>((resolve) => {
    bus.on("workflow:finished", (e) => resolve(e.status));
  });

  const def: Workflow = {
    id: "wf-norm",
    name: "norm",
    tasks: [makeTask("db"), makeTask("api", { dependsOn: ["db", "db"] })],
    createdAt: Date.now(),
  };

  workflowStore.submit(def);
  // Mutate caller object immediately after submit
  def.tasks[0].command = "MUTATED";
  def.tasks[0].dependsOn.push("api");

  assert.strictEqual(await finished, "completed");
  assert.strictEqual(workflowStore.get("wf-norm")?.tasks[0].command, "echo db");
  assert.deepStrictEqual(workflowStore.get("wf-norm")?.tasks[1].dependsOn, ["db"]);

  const plan = planStore.get("wf-norm");
  assert.ok(plan);
  assert.strictEqual(plan.waves.length, 2);
  assert.deepStrictEqual(plan.waves[0].taskIds, ["db"]);
  assert.deepStrictEqual(plan.waves[1].taskIds, ["api"]);
});

test("active duplicate workflowId submit is rejected without corrupting running state", async () => {
  let release!: () => void;
  const { bus, workflowStore, runner } = createCoreSystem(
    async (_wfId, _task, _attempt, _emit, signal) => {
      return new Promise((resolve) => {
        release = () => resolve({ ok: true, exitCode: 0 });
        signal.addEventListener("abort", () => resolve({ ok: false }));
      });
    },
  );

  const started = new Promise<void>((resolve) => {
    bus.on("workflow:started", () => resolve());
  });
  const finished = new Promise<void>((resolve) => {
    bus.on("workflow:finished", () => resolve());
  });

  workflowStore.submit({
    id: "wf-dup",
    name: "first",
    tasks: [makeTask("a")],
    createdAt: Date.now(),
  });

  await started;
  assert.strictEqual(runner.isRunning("wf-dup"), true);

  assert.throws(
    () =>
      workflowStore.submit({
        id: "wf-dup",
        name: "second",
        tasks: [makeTask("b")],
        createdAt: Date.now(),
      }),
    /currently running/,
  );

  release();
  await finished;
  assert.strictEqual(runner.isRunning("wf-dup"), false);
});

test("Runner retries failed tasks up to 3 attempts internally and succeeds on 3rd", async () => {
  const seenAttempts: number[] = [];
  const retries: number[] = [];

  const { bus, workflowStore, outputStore } = createCoreSystem(
    async (_wfId, _task, attempt, emitOutput) => {
      seenAttempts.push(attempt);
      if (attempt < 3) {
        emitOutput("stderr", `boom ${attempt}\n`);
        return { ok: false, exitCode: 1, failureReason: `fail ${attempt}` };
      }
      emitOutput("stdout", "recovered\n");
      return { ok: true, exitCode: 0 };
    },
  );

  bus.on("task:retrying", (e) => retries.push(e.nextAttempt));
  const finished = new Promise<{ status: string; attempts: number }>(
    (resolve) => {
      bus.on("workflow:finished", (e) => {
        resolve({ status: e.status, attempts: e.results.flaky.attempts });
      });
    },
  );

  workflowStore.submit({
    id: "wf-retry",
    name: "retry-demo",
    tasks: [makeTask("flaky")],
    createdAt: Date.now(),
  });

  const res = await finished;
  assert.strictEqual(res.status, "completed");
  assert.strictEqual(res.attempts, 3);
  assert.deepStrictEqual(seenAttempts, [1, 2, 3]);
  assert.deepStrictEqual(retries, [2, 3]);

  const logs = outputStore.getTaskLogs("wf-retry", "flaky");
  assert.ok(logs.some((c) => c.data.includes("Retrying")));
  assert.ok(logs.some((c) => c.data === "recovered\n"));
});

test("after 3 failed attempts downstream tasks are skipped and consumer gets failed workflow", async () => {
  const skipped: string[] = [];
  const { bus, workflowStore } = createCoreSystem(async () => ({
    ok: false,
    exitCode: 1,
    failureReason: "permanent error",
  }));

  bus.on("task:skipped", (e) => skipped.push(e.taskId));
  const finished = new Promise<{ status: string; failedTaskIds: string[] }>(
    (resolve) => {
      bus.on("workflow:finished", (e) => {
        resolve({ status: e.status, failedTaskIds: e.failedTaskIds });
      });
    },
  );

  workflowStore.submit({
    id: "wf-fail",
    name: "fail-demo",
    tasks: [makeTask("db"), makeTask("api", { dependsOn: ["db"] })],
    createdAt: Date.now(),
  });

  const res = await finished;
  assert.strictEqual(res.status, "failed");
  assert.deepStrictEqual(res.failedTaskIds, ["db"]);
  assert.deepStrictEqual(skipped, ["api"]);
});

test("requestStop aborts active task, stops ready services, and records skipped wave results", async () => {
  let serviceStopped = false;
  let sawAbort = false;

  const { bus, workflowStore, runner } = createCoreSystem(
    async (_wfId, task, _attempt, _emit, signal) => {
      if (task.id === "db") {
        return {
          ok: true,
          exitCode: 0,
          stop: () => {
            serviceStopped = true;
          },
        };
      }
      return new Promise((resolve) => {
        signal.addEventListener("abort", () => {
          sawAbort = true;
          resolve({ ok: false, failureReason: "aborted" });
        });
      });
    },
  );

  const apiStarted = new Promise<void>((resolve) => {
    bus.on("task:attempt_started", (e) => {
      if (e.taskId === "api") resolve();
    });
  });

  const finished = new Promise<{
    status: string;
    results: Record<string, { status: string }>;
  }>((resolve) => {
    bus.on("workflow:finished", (e) => {
      resolve({ status: e.status, results: e.results });
    });
  });

  workflowStore.submit({
    id: "wf-abort",
    name: "abort-demo",
    tasks: [
      makeTask("db", { type: "service" }),
      makeTask("api", { dependsOn: ["db"] }),
      makeTask("smoke-test", { dependsOn: ["api"] }),
    ],
    createdAt: Date.now(),
  });

  await apiStarted;
  assert.strictEqual(runner.requestStop("wf-abort"), true);

  const res = await finished;
  assert.strictEqual(sawAbort, true);
  assert.strictEqual(serviceStopped, true);
  assert.strictEqual(res.status, "stopped");
  assert.strictEqual(res.results["db"].status, "ready");
  assert.strictEqual(res.results["api"].status, "stopped");
  assert.strictEqual(res.results["smoke-test"].status, "stopped");
});

test("re-running a workflow clears previous logs and assigns a new runId", async () => {
  let runCount = 0;
  const { bus, workflowStore, outputStore } = createCoreSystem(
    async (_wfId, _task, _attempt, emitOutput) => {
      runCount++;
      emitOutput("stdout", `run-${runCount}`);
      return { ok: true, exitCode: 0 };
    },
  );

  const waitFinish = () =>
    new Promise<string>((resolve) => {
      const off = bus.on("workflow:finished", (e) => {
        off();
        resolve(e.runId);
      });
    });

  const def: Workflow = {
    id: "wf-rerun",
    name: "rerun",
    tasks: [makeTask("job")],
    createdAt: Date.now(),
  };

  const p1 = waitFinish();
  workflowStore.submit(def);
  const run1 = await p1;

  const p2 = waitFinish();
  workflowStore.submit(def);
  const run2 = await p2;

  assert.notStrictEqual(run1, run2);
  const logs = outputStore.getTaskLogs("wf-rerun", "job");
  assert.strictEqual(logs.length, 1);
  assert.strictEqual(logs[0].data, "run-2");
  assert.strictEqual(logs[0].runId, run2);
});

test("multiple workflows run concurrently with isolated logs and plans", async () => {
  const { bus, workflowStore, outputStore } = createCoreSystem(
    async (wfId, task, _attempt, emitOutput) => {
      emitOutput("stdout", `${wfId}:${task.id}`);
      return { ok: true, exitCode: 0 };
    },
  );

  const done = new Promise<string[]>((resolve) => {
    const ids: string[] = [];
    bus.on("workflow:finished", (e) => {
      ids.push(e.workflowId);
      if (ids.length === 2) resolve(ids.sort());
    });
  });

  workflowStore.submit({
    id: "wf-a",
    name: "alpha",
    tasks: [makeTask("serve")],
    createdAt: Date.now(),
  });
  workflowStore.submit({
    id: "wf-b",
    name: "beta",
    tasks: [makeTask("serve")],
    createdAt: Date.now(),
  });

  const ids = await done;
  assert.deepStrictEqual(ids, ["wf-a", "wf-b"]);
  assert.strictEqual(
    outputStore.getTaskLogs("wf-a", "serve")[0].data,
    "wf-a:serve",
  );
  assert.strictEqual(
    outputStore.getTaskLogs("wf-b", "serve")[0].data,
    "wf-b:serve",
  );
});

test("WorkflowStore validates definitions before emitting", () => {
  const { workflowStore } = createCoreSystem(async () => ({ ok: true }));

  assert.throws(
    () =>
      workflowStore.submit({
        id: "",
        name: "bad",
        tasks: [],
        createdAt: Date.now(),
      }),
    /non-empty id/,
  );

  assert.throws(
    () =>
      workflowStore.submit({
        id: "dup",
        name: "dup",
        tasks: [makeTask("a"), makeTask("a")],
        createdAt: Date.now(),
      }),
    /duplicate task id/,
  );

  assert.throws(
    () =>
      workflowStore.submit({
        id: "dangling",
        name: "dangling",
        tasks: [makeTask("a", { dependsOn: ["missing"] })],
        createdAt: Date.now(),
      }),
    /depends on unknown task/,
  );

  assert.throws(
    () =>
      workflowStore.submit({
        id: "self",
        name: "self",
        tasks: [makeTask("a", { dependsOn: ["a"] })],
        createdAt: Date.now(),
      }),
    /cannot depend on itself/,
  );
});

test("OutputStore bounds chunks per task and supports clear/remove", () => {
  const { outputStore } = createCoreSystem(async () => ({ ok: true }), {
    maxChunksPerTask: 3,
  });

  for (let i = 1; i <= 5; i++) {
    outputStore.append({
      workflowId: "wf-cap",
      taskId: "t1",
      attempt: 1,
      stream: "stdout",
      data: `line-${i}`,
      ts: i,
    });
  }

  const logs = outputStore.getTaskLogs("wf-cap", "t1");
  assert.deepStrictEqual(
    logs.map((l) => l.data),
    ["line-3", "line-4", "line-5"],
  );

  outputStore.clear("wf-cap");
  assert.deepStrictEqual(outputStore.getTaskLogs("wf-cap", "t1"), []);
});

test("cyclic workflow emits plan:failed and never invokes Runner", async () => {
  let started = false;

  const { bus, workflowStore } = createCoreSystem(async () => ({ ok: true }));
  bus.on("workflow:started", () => {
    started = true;
  });

  const failed = new Promise<string>((resolve) => {
    bus.on("plan:failed", (e) => resolve(e.reason));
  });

  workflowStore.submit({
    id: "wf-cycle",
    name: "cycle",
    tasks: [
      makeTask("a", { dependsOn: ["b"] }),
      makeTask("b", { dependsOn: ["a"] }),
    ],
    createdAt: Date.now(),
  });

  const failedReason = await failed;
  assert.ok(failedReason.length > 0);
  assert.strictEqual(started, false);
});
