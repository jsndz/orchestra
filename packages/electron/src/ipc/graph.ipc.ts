import { ipcMain } from "electron";
import {
  dependenciesFromTasks,
  detectCycle,
  parallelExecution,
  resolveDependencies,
  shortestPath,
  terminalNodes,
  unreachableNodes,
} from "../../../shared/dist/node.js";
import { orchestra } from "../orchestra.js";

function getActiveGraph(workflowId?: string) {
  const draft = orchestra.getDraft(workflowId);
  if (draft.tasks.length > 0 || draft.dependencies.length > 0) {
    return { tasks: draft.tasks, dependencies: draft.dependencies };
  }
  const id = workflowId || orchestra.getActiveId();
  const wf = id ? orchestra.workflowStore.get(id) : undefined;
  if (wf) {
    return {
      tasks: wf.tasks,
      dependencies: dependenciesFromTasks(wf.tasks),
    };
  }
  return { tasks: draft.tasks, dependencies: draft.dependencies };
}

export function registerGraphIPC() {
  ipcMain.handle("graph:order", (_, workflowId?: string) => {
    const { tasks, dependencies } = getActiveGraph(workflowId);
    return resolveDependencies(dependencies, tasks);
  });

  ipcMain.handle("graph:path", (_, { from, to, workflowId }) => {
    if (!from || !to) throw new Error("Invalid from or to");
    const { tasks, dependencies } = getActiveGraph(workflowId);
    return shortestPath(dependencies, tasks, from, to);
  });

  ipcMain.handle("graph:cycle", (_, workflowId?: string) => {
    const { tasks, dependencies } = getActiveGraph(workflowId);
    const ids = detectCycle(dependencies, tasks);
    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    return ids.map((id) => taskMap.get(id)?.name || "");
  });

  ipcMain.handle("graph:parallel", (_, workflowId?: string) => {
    const { tasks, dependencies } = getActiveGraph(workflowId);
    return parallelExecution(dependencies, tasks);
  });

  ipcMain.handle("graph:terminal", (_, workflowId?: string) => {
    const { tasks, dependencies } = getActiveGraph(workflowId);
    const ids = terminalNodes(dependencies, tasks);
    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    return ids.map((id) => taskMap.get(id)?.name || "");
  });

  ipcMain.handle("graph:unreachable", (_, workflowId?: string) => {
    const { tasks, dependencies } = getActiveGraph(workflowId);
    const ids = unreachableNodes(dependencies, tasks);
    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    return ids.map((id) => taskMap.get(id)?.name || "");
  });
}
