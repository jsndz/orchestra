const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  selectFolder: () => ipcRenderer.invoke("select:folder"),

  getTasks: () => ipcRenderer.invoke("tasks:get"),

  createTask: (data) => ipcRenderer.invoke("task:create", data),

  updateTask: (id, data) => ipcRenderer.invoke("task:update", { id, data }),

  deleteTask: (id) => ipcRenderer.invoke("task:delete", id),

  addDependency: (dep) => ipcRenderer.invoke("dependency:add", dep),

  removeDependency: (from, to) =>
    ipcRenderer.invoke("dependency:remove", { from, to }),

  getOrder: () => ipcRenderer.invoke("graph:order"),

  getPath: (from, to) => ipcRenderer.invoke("graph:path", { from, to }),

  detectCycle: () => ipcRenderer.invoke("graph:cycle"),

  getParallel: () => ipcRenderer.invoke("graph:parallel"),

  getTerminal: () => ipcRenderer.invoke("graph:terminal"),

  getUnreachable: () => ipcRenderer.invoke("graph:unreachable"),

  startExecution: () => ipcRenderer.invoke("execution:start"),

  stopExecution: () => ipcRenderer.invoke("execution:stop"),

  onEvent: (cb) => {
    const listener = (_, data) => cb(data);
    ipcRenderer.on("execution:event", listener);

    return () => {
      ipcRenderer.removeListener("execution:event", listener);
    };
  },
  sendTerminalInput: (terminalId, data) =>
    ipcRenderer.send("terminal:input", { terminalId, data }),
  resizeTerminal: (terminalId, cols, rows) =>
    ipcRenderer.send("terminal:resize", { terminalId, cols, rows }),
  stopTask: (id) => ipcRenderer.invoke("task:stop", id),

  onTerminalCreated: (callback) => {
    const listener = (_, config) => callback(config);
    ipcRenderer.on("terminal:created", listener);
    return () => ipcRenderer.removeListener("terminal:created", listener);
  },
  onExecutionEvent: (callback) => {
    const listener = (_, data) => callback(data);
    ipcRenderer.on("terminal:data", listener);
    return () => ipcRenderer.removeListener("terminal:data", listener);
  },
  onTaskStateChange: (callback) => {
    const listener = (_, data) => callback(data);
    ipcRenderer.on("task:state", listener);
    return () => ipcRenderer.removeListener("task:state", listener);
  },
  onGlobalStateChange: (callback) => {
    const listener = (_, data) => callback(data);
    ipcRenderer.on("global:state", listener);
    return () => ipcRenderer.removeListener("global:state", listener);
  },
  onTaskLog: (callback) => {
    const listener = (_, data) => callback(data);
    ipcRenderer.on("task:log", listener);

    return () => ipcRenderer.removeListener("task:log", listener);
  },

  terminalReady: (taskId) => ipcRenderer.invoke("terminal:ready", taskId),

  importYaml: (yaml) => ipcRenderer.invoke("yaml:import", yaml),

  exportYaml: (workflow) => ipcRenderer.invoke("yaml:export", workflow),

  getSystemStats: () => ipcRenderer.invoke("system:stats"),
  startSystemStatsStream: () => ipcRenderer.invoke("system:stats:start"),
  stopSystemStatsStream: () => ipcRenderer.invoke("system:stats:stop"),
  onSystemStatsUpdate: (callback) => {
    const listener = (_, data) => callback(data);
    ipcRenderer.on("system:stats:update", listener);
    return () => ipcRenderer.removeListener("system:stats:update", listener);
  },
  startTaskResourcesStream: () => ipcRenderer.invoke("task:resources:start"),
  stopTaskResourcesStream: () => ipcRenderer.invoke("task:resources:stop"),
  onTaskResourcesUpdate: (callback) => {
    const listener = (_, data) => callback(data);
    ipcRenderer.on("task:resources:update", listener);
    return () => ipcRenderer.removeListener("task:resources:update", listener);
  },
  openExternal: (url) => ipcRenderer.invoke("app:open-external", url),

  listWorkspaces: () => ipcRenderer.invoke("workspaces:list"),
  selectWorkspace: (workspacePath) => ipcRenderer.invoke("workspaces:select", workspacePath),
  closeWorkspace: (workspacePath) => ipcRenderer.invoke("workspaces:close", workspacePath),

  listWorkspace: (dirPath) => ipcRenderer.invoke("workspace:list", dirPath),
  loadWorkspaceWorkflow: (dirPath, name) => ipcRenderer.invoke("workspace:load", { dirPath, name }),
  saveWorkspaceWorkflow: (dirPath, name) => ipcRenderer.invoke("workspace:save", { dirPath, name }),
  getRecentWorkflows: () => ipcRenderer.invoke("workspace:recent-get"),
  addRecentWorkflow: (wf) => ipcRenderer.invoke("workspace:recent-add", wf),
  deleteRecentWorkflow: (idOrName) => ipcRenderer.invoke("workspace:recent-delete", idOrName),
  importEnv: () => ipcRenderer.invoke("env:import"),
  checkPort: (port) => ipcRenderer.invoke("port:check", port),
  killProcess: (pid) => ipcRenderer.invoke("port:kill", pid),

  mcpServerStatus: () => ipcRenderer.invoke("mcp:server-status"),
  mcpServerStart: (port) => ipcRenderer.invoke("mcp:server-start", port),
  mcpServerStop: () => ipcRenderer.invoke("mcp:server-stop"),

  autoImportWorkflow: (kind, content, cwd) =>
    ipcRenderer.invoke("workflow:autoimport", { kind, content, cwd }),
  subscribeWorkflows: () => ipcRenderer.invoke("workflow:subscribe"),
  listWorkflows: () => ipcRenderer.invoke("workflow:list"),
  getWorkflowPlan: (workflowId) =>
    ipcRenderer.invoke("workflow:plan", workflowId),
  getWorkflowLogs: (workflowId, taskId) =>
    ipcRenderer.invoke("workflow:logs", { workflowId, taskId }),
  startWorkflow: (workflowId) =>
    ipcRenderer.invoke("execution:start", workflowId),
  stopWorkflow: (workflowId) =>
    ipcRenderer.invoke("execution:stop", workflowId),
  onWorkflowEvent: (eventName, callback) => {
    const listener = (_, payload) => callback(payload);
    ipcRenderer.on(eventName, listener);
    return () => ipcRenderer.removeListener(eventName, listener);
  },
});
