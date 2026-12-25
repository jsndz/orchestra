import { Task, Dependency } from "../types.js";
import { parse } from "yaml";

export function autoImportPackageJson(
  content: string,
  cwd: string = "/",
): { tasks: Task[]; dependencies: Dependency[] } {
  const json = JSON.parse(content);
  const scripts = json.scripts || {};
  const tasks: Task[] = [];
  const dependencies: Dependency[] = [];

  for (const script of Object.keys(scripts)) {
    const isService = script === "dev" || script === "start" || script === "serve";
    tasks.push({
      id: script,
      name: script,
      command: `npm run ${script}`,
      cwd,
      dependsOn: [],
      type: isService ? "service" : "job",
      status: "idle",
      ready: { kind: "exit" },
      logRules: [],
      retries: 0,
      timeout: 0,
      env: {},
      watch: false,
    });
  }

  if (scripts.build && scripts.start) {
    dependencies.push({ from: "build", to: "start" });
    const startTask = tasks.find((t) => t.id === "start");
    startTask?.dependsOn.push("build");
  }

  return { tasks, dependencies };
}

export function autoImportProcfile(
  content: string,
  cwd: string = "/",
): { tasks: Task[]; dependencies: Dependency[] } {
  const tasks: Task[] = [];
  const dependencies: Dependency[] = [];

  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const colonIdx = trimmed.indexOf(":");
    if (colonIdx === -1) continue;

    const name = trimmed.substring(0, colonIdx).trim();
    const command = trimmed.substring(colonIdx + 1).trim();

    tasks.push({
      id: name,
      name,
      command,
      cwd,
      dependsOn: [],
      type: name === "web" ? "service" : "job",
      status: "idle",
      ready: { kind: "exit" },
      logRules: [],
      retries: 0,
      timeout: 0,
      env: {},
      watch: false,
    });
  }

  return { tasks, dependencies };
}

export function autoImportDockerCompose(
  content: string,
  cwd: string = "/",
): { tasks: Task[]; dependencies: Dependency[] } {
  const parsed = parse(content);
  const services = parsed?.services || {};
  const tasks: Task[] = [];
  const dependencies: Dependency[] = [];

  for (const [name, service] of Object.entries<any>(services)) {
    tasks.push({
      id: name,
      name,
      command: `docker compose run --rm ${name}`,
      cwd,
      dependsOn: [],
      type: "service",
      status: "idle",
      ready: { kind: "exit" },
      logRules: [],
      retries: 0,
      timeout: 0,
      env: service.environment || {},
      watch: false,
    });
  }

  for (const [name, service] of Object.entries<any>(services)) {
    const dependsOn = service?.depends_on;
    if (Array.isArray(dependsOn)) {
      for (const dep of dependsOn) {
        dependencies.push({ from: dep, to: name });
        const task = tasks.find((t) => t.id === name);
        task?.dependsOn.push(dep);
      }
    } else if (dependsOn && typeof dependsOn === "object") {
      for (const dep of Object.keys(dependsOn)) {
        dependencies.push({ from: dep, to: name });
        const task = tasks.find((t) => t.id === name);
        task?.dependsOn.push(dep);
      }
    }
  }

  return { tasks, dependencies };
}
