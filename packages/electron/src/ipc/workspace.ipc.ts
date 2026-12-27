import { ipcMain, app, dialog } from "electron";
import fs from "fs";
import path from "path";
import {
  autoImportDockerCompose,
  autoImportPackageJson,
  autoImportProcfile,
  parseWorkflowYaml,
  fromWorkflowFile,
  serializeWorkflowYaml,
  toWorkflowFile,
} from "../../../shared/dist/node.js";
import { orchestra } from "../orchestra.js";

export interface DiskRecentWorkflow {
  id: string;
  name: string;
  path: string;
  taskCount: number;
  lastRun: string;
  status: "success" | "failed" | "idle" | "running";
}

const DUMMY_WORKFLOW_NAMES = [
  "microservices-dev.yaml",
  "ci-test-pipeline.yaml",
  "data-etl-sync.yaml",
  "wf-1",
  "wf-2",
  "wf-3",
];

function getRecentWorkflowsFilePath(): string {
  const userDataDir = app.getPath("userData");
  return path.join(userDataDir, "recent-workflows.json");
}

export function readRecentWorkflowsFromDisk(): DiskRecentWorkflow[] {
  try {
    const filePath = getRecentWorkflowsFilePath();
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, "utf-8");
      const list: DiskRecentWorkflow[] = JSON.parse(data);
      if (Array.isArray(list)) {
        const cleaned = list.filter(
          (item) =>
            !DUMMY_WORKFLOW_NAMES.includes(item.name) &&
            !DUMMY_WORKFLOW_NAMES.includes(item.id),
        );
        if (cleaned.length !== list.length) {
          writeRecentWorkflowsToDisk(cleaned);
        }
        return cleaned;
      }
    }
  } catch (err) {
    console.error("Failed to read recent workflows from disk:", err);
  }
  return [];
}

export function writeRecentWorkflowsToDisk(recents: DiskRecentWorkflow[]): void {
  try {
    const filePath = getRecentWorkflowsFilePath();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(recents, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to write recent workflows to disk:", err);
  }
}

export function addRecentWorkflowToDisk(
  item: Partial<DiskRecentWorkflow> & { name: string },
): DiskRecentWorkflow[] {
  const current = readRecentWorkflowsFromDisk();
  const entry: DiskRecentWorkflow = {
    id: `wf-${Date.now()}`,
    name: item.name,
    path: item.path || `./${item.name}`,
    taskCount: item.taskCount || 1,
    lastRun: item.lastRun || "Just now",
    status: item.status || "idle",
  };
  const filtered = current.filter(
    (r) => r.name !== item.name && !DUMMY_WORKFLOW_NAMES.includes(r.name),
  );
  const updated = [entry, ...filtered].slice(0, 5);
  writeRecentWorkflowsToDisk(updated);
  return updated;
}

export function deleteRecentWorkflowFromDisk(
  idOrName: string,
): DiskRecentWorkflow[] {
  const current = readRecentWorkflowsFromDisk();
  const updated = current.filter(
    (r) => r.id !== idOrName && r.name !== idOrName,
  );
  writeRecentWorkflowsToDisk(updated);
  return updated;
}

export function registerWorkspaceIPC() {
  ipcMain.handle("workspaces:list", () => orchestra.listWorkflows());

  ipcMain.handle("workspaces:select", (_, id: string) => {
    const draft = orchestra.setActiveId(id);
    return { ok: true, id: draft.id, path: draft.workspacePath ?? draft.id, name: draft.name };
  });

  ipcMain.handle("workspaces:close", (_, id: string) => {
    const ok = orchestra.runner.requestStop(id);
    if (orchestra.getActiveId() === id) {
      orchestra.setActiveId("");
    }
    return { ok, activeId: orchestra.getActiveId() };
  });

  ipcMain.handle("yaml:import", (_, yaml: string) => {
    if (!yaml) throw new Error("Missing yaml");
    const file = parseWorkflowYaml(yaml);
    const { tasks: newTasks, dependencies: newDeps } = fromWorkflowFile(file);
    const draft = orchestra.getDraft();
    draft.tasks = newTasks;
    draft.dependencies = newDeps;
    draft.name = file.name || draft.name;

    const wfName = file.name || "imported-workflow";
    const fileName =
      wfName.endsWith(".yaml") || wfName.endsWith(".yml")
        ? wfName
        : `${wfName}.yaml`;
    addRecentWorkflowToDisk({
      name: fileName,
      path: `./${fileName}`,
      taskCount: newTasks.length,
      status: "idle",
      lastRun: "Just now",
    });

    return { ok: true };
  });

  ipcMain.handle(
    "workflow:autoimport",
    (
      _,
      {
        kind,
        content,
        cwd,
      }: {
        kind: "package.json" | "procfile" | "docker-compose";
        content: string;
        cwd?: string;
      },
    ) => {
      if (!content) throw new Error("Missing file content");
      let imported;
      switch (kind) {
        case "package.json":
          imported = autoImportPackageJson(content, cwd || ".");
          break;
        case "procfile":
          imported = autoImportProcfile(content, cwd || ".");
          break;
        case "docker-compose":
          imported = autoImportDockerCompose(content, cwd || ".");
          break;
        default:
          throw new Error(`Unsupported import kind: ${String(kind)}`);
      }
      const draft = orchestra.getDraft();
      draft.tasks = imported.tasks;
      draft.dependencies = imported.dependencies;
      return { ok: true, taskCount: imported.tasks.length };
    },
  );

  ipcMain.handle("yaml:export", (_, workflow: string) => {
    if (!workflow) throw new Error("Missing workflow name");
    const draft = orchestra.getDraft();
    const currentTasks = draft.tasks;
    const currentDeps = draft.dependencies;
    const file = toWorkflowFile(currentTasks, currentDeps, workflow, 1);
    const resultYaml = serializeWorkflowYaml(file);

    if (currentTasks.length > 0) {
      const fileName =
        workflow.endsWith(".yaml") || workflow.endsWith(".yml")
          ? workflow
          : `${workflow}.yaml`;
      addRecentWorkflowToDisk({
        name: fileName,
        path: `./${fileName}`,
        taskCount: currentTasks.length,
        status: "idle",
        lastRun: "Just now",
      });
    }

    return resultYaml;
  });

  ipcMain.handle("workspace:recent-get", () => readRecentWorkflowsFromDisk());

  ipcMain.handle(
    "workspace:recent-add",
    (_, wf: Partial<DiskRecentWorkflow> & { name: string }) =>
      addRecentWorkflowToDisk(wf),
  );

  ipcMain.handle("workspace:recent-delete", (_, idOrName: string) =>
    deleteRecentWorkflowFromDisk(idOrName),
  );

  ipcMain.handle("workspace:list", async (_, dirPath: string) => {
    try {
      if (!dirPath) return [];
      const files = await fs.promises.readdir(dirPath);
      return files
        .filter((f) => f.endsWith(".yaml") || f.endsWith(".yml"))
        .map((f) => f.replace(/\.(yaml|yml)$/, ""));
    } catch (e) {
      console.error(e);
      return [];
    }
  });

  ipcMain.handle(
    "workspace:load",
    async (_, { dirPath, name }: { dirPath: string; name: string }) => {
      try {
        const filePath = path.join(dirPath, `${name}.yaml`);
        const altFilePath = path.join(dirPath, `${name}.yml`);
        let content = "";
        if (fs.existsSync(filePath)) {
          content = await fs.promises.readFile(filePath, "utf-8");
        } else if (fs.existsSync(altFilePath)) {
          content = await fs.promises.readFile(altFilePath, "utf-8");
        } else {
          throw new Error("File not found");
        }

        const file = parseWorkflowYaml(content);
        const { tasks: newTasks, dependencies: newDeps } = fromWorkflowFile(file);
        const draft = orchestra.setActiveId(dirPath);
        draft.workspacePath = dirPath;
        draft.name = name;
        draft.tasks = newTasks;
        draft.dependencies = newDeps;

        addRecentWorkflowToDisk({
          name: `${name}.yaml`,
          path: filePath,
          taskCount: newTasks.length,
          status: "idle",
          lastRun: "Just now",
        });

        return { ok: true };
      } catch (e: any) {
        console.error(e);
        return { ok: false, error: e.message };
      }
    },
  );

  ipcMain.handle(
    "workspace:save",
    async (_, { dirPath, name }: { dirPath: string; name: string }) => {
      try {
        const draft = orchestra.getDraft(dirPath);
        const currentTasks = draft.tasks;
        const currentDeps = draft.dependencies;
        const file = toWorkflowFile(currentTasks, currentDeps, name, 1);
        const content = serializeWorkflowYaml(file);
        const filePath = path.join(dirPath, `${name}.yaml`);
        await fs.promises.writeFile(filePath, content, "utf-8");

        addRecentWorkflowToDisk({
          name: `${name}.yaml`,
          path: filePath,
          taskCount: currentTasks.length,
          status: "idle",
          lastRun: "Just now",
        });

        return { ok: true };
      } catch (e: any) {
        console.error(e);
        return { ok: false, error: e.message };
      }
    },
  );

  ipcMain.handle("env:import", async () => {
    try {
      const result = await dialog.showOpenDialog({
        title: "Select .env file to import",
        properties: ["openFile"],
        filters: [
          { name: "Environment Files", extensions: ["env"] },
          { name: "All Files", extensions: ["*"] },
        ],
      });

      if (result.canceled || result.filePaths.length === 0) return null;
      return await fs.promises.readFile(result.filePaths[0], "utf-8");
    } catch (e) {
      console.error("Failed to import .env file:", e);
      return null;
    }
  });
}
