import test from "node:test";
import assert from "node:assert/strict";
import {
  parallelExecution,
  resolveDependencies,
  detectCycle,
} from "../packages/shared/dist/node.js";

test("Workflow Graph Engine Test Suite", async (t) => {
  await t.test("linear dependency ordering (DB -> Server -> Web)", () => {
    const tasks = [
      { id: "1", name: "Database", command: "docker run postgres", cwd: "/", dependsOn: [], type: "job" as const, status: "idle" as const, logRules: [], retries: 0, timeout: 0, env: {}, watch: false },
      { id: "2", name: "BackendServer", command: "npm run start:api", cwd: "/", dependsOn: ["1"], type: "service" as const, status: "idle" as const, logRules: [], retries: 0, timeout: 0, env: {}, watch: false },
      { id: "3", name: "WebFrontend", command: "npm run dev", cwd: "/", dependsOn: ["2"], type: "service" as const, status: "idle" as const, logRules: [], retries: 0, timeout: 0, env: {}, watch: false },
    ];

    const dependencies = [
      { from: "1", to: "2" }, // DB -> Server
      { from: "2", to: "3" }, // Server -> Web
    ];

    const res = resolveDependencies(dependencies, tasks);

    assert.equal(res.ok, true, "Should resolve dependencies successfully");
    assert.deepEqual(res.order, ["Database", "BackendServer", "WebFrontend"]);
  });

  await t.test("parallel execution levels for independent tasks", () => {
    const tasks = [
      { id: "db", name: "PostgresDB", command: "docker run pg", cwd: "/", dependsOn: [], type: "job" as const, status: "idle" as const, logRules: [], retries: 0, timeout: 0, env: {}, watch: false },
      { id: "redis", name: "RedisCache", command: "docker run redis", cwd: "/", dependsOn: [], type: "job" as const, status: "idle" as const, logRules: [], retries: 0, timeout: 0, env: {}, watch: false },
      { id: "api", name: "APIServer", command: "npm start", cwd: "/", dependsOn: ["db", "redis"], type: "service" as const, status: "idle" as const, logRules: [], retries: 0, timeout: 0, env: {}, watch: false },
    ];

    const dependencies = [
      { from: "db", to: "api" },
      { from: "redis", to: "api" },
    ];

    const res = parallelExecution(dependencies, tasks);

    assert.equal(res.ok, true);
    assert.ok(res.levels);
    assert.equal(res.levels.length, 2);

    const level0Tasks = res.levels[0].map((t) => t.name);
    assert.equal(level0Tasks.length, 2);
    assert.ok(level0Tasks.includes("PostgresDB"));
    assert.ok(level0Tasks.includes("RedisCache"));

    const level1Tasks = res.levels[1].map((t) => t.name);
    assert.deepEqual(level1Tasks, ["APIServer"]);
  });

  await t.test("cycle detection (A -> B -> A)", () => {
    const tasks = [
      { id: "a", name: "TaskA", command: "echo A", cwd: "/", dependsOn: ["b"], type: "job" as const, status: "idle" as const, logRules: [], retries: 0, timeout: 0, env: {}, watch: false },
      { id: "b", name: "TaskB", command: "echo B", cwd: "/", dependsOn: ["a"], type: "job" as const, status: "idle" as const, logRules: [], retries: 0, timeout: 0, env: {}, watch: false },
    ];

    const dependencies = [
      { from: "a", to: "b" },
      { from: "b", to: "a" },
    ];

    const cycle = detectCycle(dependencies, tasks);
    assert.ok(cycle.length > 0, "Cycle should be detected");
  });
});
