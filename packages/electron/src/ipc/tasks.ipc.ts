import { randomUUID } from "node:crypto";
import { ipcMain } from "electron";
import type { Dependency, Task, Workflow } from "../../../shared/dist/node.js";
import { orchestra } from "../orchestra.js";
import { registerExecutionIPC } from "./execution.ipc.js";
import { registerWorkspaceIPC } from "./workspace.ipc.js";
import { registerSystemIPC } from "./system.ipc.js";

export {
  readRecentWorkflowsFromDisk,
  writeRecentWorkflowsToDisk,
  addRecentWorkflowToDisk,
  type DiskRecentWorkflow,
} from "./workspace.ipc.js";

/**
 * Registers task/dependency CRUD IPC handlers backed by OrchestraRuntime drafts,
 * plus `workflow:submit` to push a Workflow into the one-way event stream.
 */
export function registerTaskIPC() {
  ipcMain.handle("tasks:get", (_, workflowId?: string) => {
    const draft = orchestra.getDraft(workflowId);
    return {
      tasks: draft.tasks,
      dependencies: draft.dependencies,
    };
  });

  ipcMain.handle(
    "task:create",
    (_, body: Partial<Task>, workflowId?: string) => {
      const draft = orchestra.getDraft(workflowId);
      const task: Task = {
        id: body.id || randomUUID(),
        name: body.name || "Untitled Task",
        command: body.command || "",
        cwd: body.cwd || ".",
        dependsOn: body.dependsOn || [],
        type: body.type || "job",
        status: "idle",
        ready: body.ready,
        logRules: body.logRules,
        x: body.x,
        y: body.y,
        retries: body.retries,
        timeout: body.timeout,
        env: body.env,
        watch: body.watch ?? false,
      };
      draft.tasks.push(task);
      return task;
    },
  );

  ipcMain.handle(
    "task:update",
    (
      _,
      {
        id,
        data,
        workflowId,
      }: { id: string; data: Partial<Task>; workflowId?: string },
    ) => {
      const draft = orchestra.getDraft(workflowId);
      const idx = draft.tasks.findIndex((t) => t.id === id);
      if (idx === -1) throw new Error(`Task "${id}" not found`);
      draft.tasks[idx] = { ...draft.tasks[idx], ...data, id };
      return draft.tasks[idx];
    },
  );

  ipcMain.handle("task:delete", (_, id: string, workflowId?: string) => {
    const draft = orchestra.getDraft(workflowId);
    draft.tasks = draft.tasks.filter((t) => t.id !== id);
    draft.dependencies = draft.dependencies.filter(
      (d) => d.from !== id && d.to !== id,
    );
    return { ok: true };
  });

  ipcMain.handle(
    "dependency:add",
    (_, dep: Dependency & { workflowId?: string }) => {
      const draft = orchestra.getDraft(dep.workflowId);
      const exists = draft.dependencies.some(
        (d) => d.from === dep.from && d.to === dep.to,
      );
      if (!exists) {
        draft.dependencies.push({ from: dep.from, to: dep.to });
      }
      return { ok: true };
    },
  );

  ipcMain.handle(
    "dependency:remove",
    (
      _,
      {
        from,
        to,
        workflowId,
      }: { from: string; to: string; workflowId?: string },
    ) => {
      const draft = orchestra.getDraft(workflowId);
      draft.dependencies = draft.dependencies.filter(
        (d) => !(d.from === from && d.to === to),
      );
      return { ok: true };
    },
  );

  ipcMain.handle("workflow:submit", (_, workflow: Workflow) => {
    return orchestra.submitWorkflow(workflow);
  });

  registerExecutionIPC();
  registerWorkspaceIPC();
  registerSystemIPC();
}
