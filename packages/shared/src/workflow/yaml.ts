import { parse, stringify } from "yaml";
import { Dependency, Task, LogRule } from "../types.js";

interface YamlLogRule {
  id: string;
  label: string;
  match: string;
  color?: string;
  enabled: boolean;
  isRegex?: boolean;
}

interface YamlTask {
  cwd: string;
  command: string;
  type: "job" | "service";
  ready?: {
    kind: "exit" | "port" | "log" | "http";
    port?: number;
    match?: string;
    isRegex?: boolean;
    url?: string;
    code?: number;
  };
  dependsOn?: string[];
  logRules?: YamlLogRule[];
  x?: number;
  y?: number;
  retries?: number;
  timeout?: number;
  env?: Record<string, string>;
  watch?: boolean;
}

type WorkflowFile = {
  version: number;
  name: string;
  tasks: Record<string, YamlTask>;
};

function normalizeId(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".");
}

function serializeReady(ready?: Task["ready"]): YamlTask["ready"] {
  if (!ready) return undefined;

  switch (ready.kind) {
    case "port":
      return { kind: "port", port: ready.port };
    case "log":
      return {
        kind: "log",
        match: typeof ready.match === "string" ? ready.match : ready.match.source,
        isRegex: ready.isRegex,
      };
    case "http":
      return { kind: "http", url: ready.url, code: ready.code };
    default:
      return { kind: "exit" };
  }
}

function deserializeReady(ready?: YamlTask["ready"]): Task["ready"] {
  if (!ready) return undefined;

  switch (ready.kind) {
    case "port":
      return { kind: "port", port: ready.port ?? 0 };
    case "log":
      return {
        kind: "log",
        match: ready.match ?? "",
        isRegex: !!ready.isRegex,
      };
    case "http":
      return { kind: "http", url: ready.url ?? "", code: ready.code };
    default:
      return { kind: "exit" };
  }
}

function serializeLogRules(rules?: Task["logRules"]): YamlLogRule[] | undefined {
  return rules?.map((r: LogRule) => ({
    id: r.id,
    label: r.label,
    match: typeof r.match === "string" ? r.match : r.match.source,
    color: r.color,
    enabled: r.enabled,
    isRegex: r.isRegex || r.match instanceof RegExp,
  }));
}

function deserializeLogRules(rules?: YamlLogRule[]): Task["logRules"] | undefined {
  return rules?.map((r) => ({
    id: r.id,
    label: r.label,
    match: r.isRegex ? new RegExp(r.match) : r.match,
    isRegex: !!r.isRegex,
    color: r.color,
    enabled: r.enabled,
  }));
}

export function toWorkflowFile(
  tasks: Task[],
  deps: Dependency[],
  workflowName: string,
  version: number,
): WorkflowFile {
  const taskRecord: Record<string, YamlTask> = {};

  for (const t of tasks) {
    const id = normalizeId(t.name);
    taskRecord[id] = {
      cwd: t.cwd,
      command: t.command,
      type: t.type,
      ready: serializeReady(t.ready),
      dependsOn: [],
      logRules: serializeLogRules(t.logRules),
      x: t.x,
      y: t.y,
      retries: t.retries,
      timeout: t.timeout,
      env: t.env,
      watch: t.watch,
    };
  }

  for (const d of deps) {
    const fromTask = tasks.find((t) => t.id === d.from);
    const toTask = tasks.find((t) => t.id === d.to);

    if (fromTask && toTask) {
      const from = normalizeId(fromTask.name);
      const to = normalizeId(toTask.name);
      taskRecord[to]?.dependsOn?.push(from);
    }
  }

  return { version, name: workflowName, tasks: taskRecord };
}

export function fromWorkflowFile(file: WorkflowFile): { tasks: Task[]; dependencies: Dependency[] } {
  const tasks: Task[] = [];
  const dependencies: Dependency[] = [];

  for (const [id, t] of Object.entries(file.tasks)) {
    tasks.push({
      id,
      name: id,
      cwd: t.cwd,
      command: t.command,
      dependsOn: [],
      type: t.type,
      ready: deserializeReady(t.ready),
      status: "idle",
      logRules: deserializeLogRules(t.logRules),
      x: t.x,
      y: t.y,
      retries: t.retries ?? 0,
      timeout: t.timeout ?? 0,
      env: t.env ?? {},
      watch: t.watch ?? false,
    });
  }

  for (const [to, t] of Object.entries(file.tasks)) {
    for (const from of t.dependsOn ?? []) {
      dependencies.push({ from, to });
      const task = tasks.find((x) => x.id === to);
      task?.dependsOn.push(from);
    }
  }

  return { tasks, dependencies };
}

export function serializeWorkflowYaml(file: WorkflowFile): string {
  return stringify(file);
}

export function parseWorkflowYaml(yaml: string): WorkflowFile {
  return parse(yaml);
}
