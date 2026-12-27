import { Task } from ".";

export {};

declare global {
  interface Window {
    api: {
      getTasks: () => Promise<{ tasks: Task[]; dependencies: any[] }>;
      createTask: (data: Partial<Task>) => Promise<Task>;
      updateTask: (id: string, data: Partial<Task>) => Promise<Task>;
      deleteTask: (id: string) => Promise<{ ok: boolean }>;

      addDependency: (dep: {
        from: string;
        to: string;
      }) => Promise<{ ok: true }>;
      removeDependency: (from: string, to: string) => Promise<{ ok: true }>;
      selectFolder: () => Promise<string | null>;
      getOrder: () => Promise<any>;
      getPath: (from: string, to: string) => Promise<any>;
      detectCycle: () => Promise<string[]>;
      getParallel: () => Promise<any>;
      getTerminal: () => Promise<string[]>;
      getUnreachable: () => Promise<string[]>;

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
      importYaml: (yaml: string) => Promise<{ ok: true }>;
      exportYaml: (workflow: string) => Promise<string>;

      getSystemStats: () => Promise<any>;
      startSystemStatsStream: () => Promise<any>;
      stopSystemStatsStream: () => Promise<any>;
      onSystemStatsUpdate: (cb: (data: any) => void) => () => void;
      startTaskResourcesStream: () => Promise<any>;
      stopTaskResourcesStream: () => Promise<any>;
      onTaskResourcesUpdate: (cb: (data: any) => void) => () => void;
      openExternal: (url: string) => Promise<any>;

      listWorkspaces?: () => Promise<Array<{ id?: string; path: string; name: string; active: boolean; taskCount: number; running?: boolean; globalState?: string }>>;
      selectWorkspace?: (workspacePath: string) => Promise<{ ok: boolean; id?: string; path: string; name: string }>;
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
      deleteRecentWorkflow?: (idOrName: string) => Promise<any[]>;

      importEnv: () => Promise<string | null>;

      checkPort: (port: number) => Promise<{ inUse: boolean; pid?: number; command?: string }>;
      killProcess: (pid: number) => Promise<{ ok: boolean; error?: string }>;

      mcpServerStatus: () => Promise<{ running: boolean; port: number }>;
      mcpServerStart: (port?: number) => Promise<{ success: boolean; port: number; error?: string }>;
      mcpServerStop: () => Promise<{ success: boolean; error?: string }>;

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
