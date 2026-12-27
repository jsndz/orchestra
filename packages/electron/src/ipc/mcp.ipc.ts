import crypto from "node:crypto";
import type http from "node:http";
import { ipcMain } from "electron";
import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { Task } from "../../../shared/dist/node.js";
import { orchestra } from "../orchestra.js";

let httpServer: http.Server | null = null;
let currentServerPort = 3030;
let isServerRunning = false;

export function getMcpServerStatus(): {
  running: boolean;
  port: number;
} {
  return {
    running: isServerRunning,
    port: currentServerPort,
  };
}

function createMcpInstance() {
  const server = new McpServer({
    name: "Orchestra MCP",
    version: "2.0.0",
  });

  server.registerTool(
    "create_workflow",
    {
      description:
        "Create an empty draft workflow visible live in the Orchestra UI. Follow with add_task / add_dependency and then start_workflow.",
      inputSchema: {
        workflowId: z.string().optional(),
        name: z.string(),
        workspacePath: z.string().optional(),
      },
    },
    async ({ workflowId, name, workspacePath }) => {
      const id = workflowId || crypto.randomUUID();
      const draft = orchestra.createDraft(name, workspacePath, id);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ workflowId: draft.id, name: draft.name }),
          },
        ],
      };
    },
  );

  server.registerTool(
    "add_task",
    {
      description:
        "Add a task (and optional dependsOn edges) to a draft workflow. Updates the Orchestra UI live.",
      inputSchema: {
        workflowId: z.string(),
        id: z.string(),
        name: z.string(),
        command: z.string(),
        cwd: z.string().optional(),
        type: z.enum(["job", "service"]).optional(),
        dependsOn: z.array(z.string()).optional(),
        retries: z.number().int().min(0).optional(),
        timeout: z.number().min(0).optional(),
        watch: z.boolean().optional(),
      },
    },
    async ({ workflowId, id, name, command, cwd, type, dependsOn, retries, timeout, watch }) => {
      const draft = orchestra.getDraft(workflowId);
      const task: Task = {
        id,
        name,
        command,
        cwd: cwd || draft.workspacePath || process.cwd(),
        dependsOn: dependsOn || [],
        type: type || "job",
        status: "idle",
        retries,
        timeout,
        watch: watch ?? false,
      };
      const existingIdx = draft.tasks.findIndex((t) => t.id === id);
      if (existingIdx !== -1) {
        draft.tasks[existingIdx] = task;
      } else {
        draft.tasks.push(task);
      }
      for (const from of task.dependsOn ?? []) {
        const exists = draft.dependencies.some(
          (d) => d.from === from && d.to === task.id,
        );
        if (!exists) {
          draft.dependencies.push({ from, to: task.id });
        }
      }
      orchestra.emitDraftUpdated(draft);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              ok: true,
              workflowId: draft.id,
              taskId: task.id,
              taskCount: draft.tasks.length,
            }),
          },
        ],
      };
    },
  );

  server.registerTool(
    "add_dependency",
    {
      description:
        "Add a dependency edge (from -> to) to a draft workflow. Updates the Orchestra UI live.",
      inputSchema: {
        workflowId: z.string(),
        from: z.string(),
        to: z.string(),
      },
    },
    async ({ workflowId, from, to }) => {
      const draft = orchestra.getDraft(workflowId);
      const exists = draft.dependencies.some(
        (d) => d.from === from && d.to === to,
      );
      if (!exists) {
        draft.dependencies.push({ from, to });
      }
      const target = draft.tasks.find((t) => t.id === to);
      if (target) {
        target.dependsOn = Array.from(new Set([...(target.dependsOn ?? []), from]));
      }
      orchestra.emitDraftUpdated(draft);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              ok: true,
              workflowId: draft.id,
              from,
              to,
              dependencyCount: draft.dependencies.length,
            }),
          },
        ],
      };
    },
  );

  server.registerTool(
    "start_workflow",
    {
      description:
        "Validate, plan, and start executing a draft workflow previously created with create_workflow.",
      inputSchema: {
        workflowId: z.string(),
      },
    },
    async ({ workflowId }) => {
      const wf = orchestra.submitDraft(workflowId);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ ok: true, workflowId: wf.id, name: wf.name }),
          },
        ],
      };
    },
  );

  server.registerTool(
    "submit_workflow",
    {
      description:
        "Submit a workflow (tasks with dependsOn) to Orchestra and start execution.",
      inputSchema: {
        workflowId: z.string().optional(),
        name: z.string(),
        workspacePath: z.string().optional(),
        tasks: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            command: z.string(),
            cwd: z.string().optional(),
            type: z.enum(["job", "service"]).optional(),
            dependsOn: z.array(z.string()).optional(),
            retries: z.number().int().min(0).optional(),
            timeout: z.number().min(0).optional(),
            watch: z.boolean().optional(),
          }),
        ),
      },
    },
    async ({ workflowId, name, workspacePath, tasks }) => {
      const id = workflowId || crypto.randomUUID();
      const normalizedTasks: Task[] = tasks.map((t) => ({
        id: t.id,
        name: t.name,
        command: t.command,
        cwd: t.cwd || workspacePath || process.cwd(),
        dependsOn: t.dependsOn || [],
        type: t.type || "job",
        status: "idle",
        retries: t.retries,
        timeout: t.timeout,
        watch: t.watch ?? false,
      }));
      const wf = orchestra.submitWorkflow({
        id,
        name,
        workspacePath,
        tasks: normalizedTasks,
        createdAt: Date.now(),
      });
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ workflowId: wf.id, name: wf.name }),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_plan",
    {
      description: "Get the computed execution plan for a workflowId.",
      inputSchema: { workflowId: z.string() },
    },
    async ({ workflowId }) => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(orchestra.planStore.get(workflowId) ?? null),
        },
      ],
    }),
  );

  server.registerTool(
    "get_logs",
    {
      description:
        "Get captured output logs for a workflowId (optionally filtered by taskId).",
      inputSchema: { workflowId: z.string(), taskId: z.string().optional() },
    },
    async ({ workflowId, taskId }) => {
      const data = taskId
        ? orchestra.outputStore.getTaskLogs(workflowId, taskId)
        : orchestra.outputStore.getWorkflowLogs(workflowId);
      return { content: [{ type: "text", text: JSON.stringify(data) }] };
    },
  );

  server.registerTool(
    "stop_workflow",
    {
      description: "Stop an actively running workflow by workflowId.",
      inputSchema: { workflowId: z.string() },
    },
    async ({ workflowId }) => ({
      content: [
        {
          type: "text",
          text: JSON.stringify({ ok: orchestra.runner.requestStop(workflowId) }),
        },
      ],
    }),
  );

  server.registerTool(
    "list_workflows",
    {
      description: "List all workflows and their running state.",
      inputSchema: {},
    },
    async () => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(orchestra.listWorkflows()),
        },
      ],
    }),
  );

  return server;
}

export function startMcpServer(port: number = 3030): {
  success: boolean;
  port: number;
  error?: string;
} {
  if (isServerRunning && httpServer) {
    return { success: true, port: currentServerPort };
  }

  try {
    currentServerPort = port;
    const app = express();
    app.use(express.json());

    const transports = new Map<string, StreamableHTTPServerTransport>();

    app.post("/mcp", async (req, res) => {
      try {
        const sessionId = req.header("mcp-session-id");
        let transport: StreamableHTTPServerTransport | undefined;

        if (sessionId) {
          transport = transports.get(sessionId);
          if (!transport) {
            res.status(404).send("Unknown session");
            return;
          }
        } else if (isInitializeRequest(req.body)) {
          transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: () => crypto.randomUUID(),
            onsessioninitialized: (sid) => {
              transports.set(sid, transport!);
            },
          });
          transport.onclose = () => {
            if (transport?.sessionId) {
              transports.delete(transport.sessionId);
            }
          };
          const mcp = createMcpInstance();
          await mcp.connect(transport);
        } else {
          res.status(400).send("Missing mcp-session-id header");
          return;
        }

        await transport.handleRequest(req, res, req.body);
      } catch (err) {
        console.error("[MCP HTTP] Error:", err);
        if (!res.headersSent) {
          res.status(500).json({ error: "Internal MCP server error" });
        }
      }
    });

    app.get("/mcp", async (req, res) => {
      const sessionId = req.header("mcp-session-id");
      const transport = sessionId ? transports.get(sessionId) : undefined;
      if (!transport) {
        res.status(400).send("Invalid or missing mcp-session-id");
        return;
      }
      await transport.handleRequest(req, res);
    });

    app.delete("/mcp", async (req, res) => {
      const sessionId = req.header("mcp-session-id");
      const transport = sessionId ? transports.get(sessionId) : undefined;
      if (!transport) {
        res.status(400).send("Invalid or missing mcp-session-id");
        return;
      }
      await transport.handleRequest(req, res);
    });

    httpServer = app.listen(port, "127.0.0.1");
    isServerRunning = true;
    return { success: true, port: currentServerPort };
  } catch (err: unknown) {
    isServerRunning = false;
    httpServer = null;
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, port: currentServerPort, error: message };
  }
}

export function stopMcpServer(): { success: boolean; error?: string } {
  if (!httpServer && !isServerRunning) {
    return { success: true };
  }
  try {
    httpServer?.close();
    httpServer = null;
    isServerRunning = false;
    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function registerMcpIPC() {
  ipcMain.handle("mcp:server-status", () => getMcpServerStatus());
  ipcMain.handle("mcp:server-start", (_, port?: number) =>
    startMcpServer(port || 3030),
  );
  ipcMain.handle("mcp:server-stop", () => stopMcpServer());
}
