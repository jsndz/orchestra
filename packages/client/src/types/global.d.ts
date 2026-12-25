import { Task } from ".";

export {};

declare global {
  interface Window {
    api: {
      // TASKS
      getTasks: () => Promise<{ tasks: Task[]; dependencies: any[] }>;
      createTask: (data: Partial<Task>) => Promise<Task>;
      updateTask: (id: string, data: Partial<Task>) => Promise<Task>;
      deleteTask: (id: string) => Promise<{ ok: boolean }>;

      // DEPENDENCIES
      addDependency: (dep: {
        from: string;
        to: string;
      }) => Promise<{ ok: true }>;
      removeDependency: (from: string, to: string) => Promise<{ ok: true }>;
      selectFolder: () => Promise<string | null>;
      // GRAPH
      getOrder: () => Promise<any>;
      getPath: (from: string, to: string) => Promise<any>;
      detectCycle: () => Promise<string[]>;
      getParallel: () => Promise<any>;
      getTerminal: () => Promise<string[]>;
      getUnreachable: () => Promise<string[]>;

      // EXECUTION
      startExecution: () => void;
      stopExecution: () => Promise<any>;
      stopTask?: (id: string) => Promise<any>;
      sendTerminalInput: (terminalId: string, data: string) => void;
      resizeTerminal?: (terminalId: string, cols: number, rows: number) => void;
      onExecutionEvent: (cb: (data: any) => void) => () => void;
      onTaskStateChange: (cb: (data: any) => void) => () => void;
      onGlobalStateChange: (cb: (data: any) => void) => () => void;

      onTaskLog: (
        cb: (data: {
          taskId: string;
          message: string;
          ts: number;
          color?: string;
          ruleId?: string;
          label?: string;
        }) => void,
      ) => () => void;
      onTerminalCreated: (cb: (config: any) => void) => () => void;
      terminalReady: (id: string) => void;
      // YAML
      importYaml: (yaml: string) => Promise<{ ok: true }>;
      exportYaml: (workflow: string) => Promise<string>;

      // SYSTEM
      getSystemStats: () => Promise<any>;
      startSystemStatsStream: () => Promise<any>;
      stopSystemStatsStream: () => Promise<any>;
      onSystemStatsUpdate: (cb: (data: any) => void) => () => void;
      startTaskResourcesStream: () => Promise<any>;
      stopTaskResourcesStream: () => Promise<any>;
      onTaskResourcesUpdate: (cb: (data: any) => void) => () => void;
      openExternal: (url: string) => Promise<any>;

      // WORKSPACE
      listWorkspaces?: () => Promise<Array<{ path: string; name: string; active: boolean; taskCount: number; globalState: string }>>;
      selectWorkspace?: (workspacePath: string) => Promise<{ ok: boolean; path: string; name: string }>;
      closeWorkspace?: (workspacePath: string) => Promise<{ ok: boolean; activePath: string }>;
      listWorkspace: (dirPath: string) => Promise<string[]>;
      loadWorkspaceWorkflow: (
        dirPath: string,
        name: string,
      ) => Promise<{ ok: boolean; error?: string }>;
      saveWorkspaceWorkflow: (
        dirPath: string,
        name: string,
      ) => Promise<{ ok: boolean; error?: string }>;
      getRecentWorkflows: () => Promise<any[]>;
      addRecentWorkflow: (wf: any) => Promise<any[]>;

      // ENV
      importEnv: () => Promise<string | null>;

      // PORT
      checkPort: (port: number) => Promise<{ inUse: boolean; pid?: number; command?: string }>;
      killProcess: (pid: number) => Promise<{ ok: boolean; error?: string }>;

      // MCP HTTP SERVER
      mcpServerStatus: () => Promise<{ running: boolean; port: number; token?: string }>;
      mcpServerStart: (port?: number) => Promise<{ success: boolean; port: number; token?: string; error?: string }>;
      mcpServerStop: () => Promise<{ success: boolean; error?: string }>;

      // WORKFLOW WATCH STREAM & OUTPUT UI
      autoImportWorkflow?: (
        kind: "package.json" | "procfile" | "docker-compose",
        content: string,
        cwd?: string,
      ) => Promise<{ ok: boolean; taskCount: number }>;
      subscribeWorkflows?: () => Promise<{ ok: boolean }>;
      listWorkflows?: () => Promise<
        Array<{
          id: string;
          name: string;
          taskCount: number;
          running: boolean;
          hasPlan: boolean;
        }>
      >;
      getWorkflowPlan?: (workflowId: string) => Promise<any>;
      getWorkflowLogs?: (
        workflowId: string,
        taskId?: string,
      ) => Promise<any>;
      startWorkflow?: (workflowId?: string) => Promise<{ ok: boolean; workflowId: string }>;
      stopWorkflow?: (workflowId?: string) => Promise<{ ok: boolean }>;
      onWorkflowEvent?: (
        eventName: string,
        cb: (payload: any) => void,
      ) => () => void;
    };
  }
}
