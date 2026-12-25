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
let currentAuthToken = crypto.randomBytes(16).toString("hex");

export function getMcpAuthToken(): string {
  if (!currentAuthToken) {
    currentAuthToken = crypto.randomBytes(16).toString("hex");
  }
  return currentAuthToken;
}

export function getMcpServerStatus(): {
  running: boolean;
  port: number;
  token: string;
} {
  return {
    running: isServerRunning,
    port: currentServerPort,
    token: getMcpAuthToken(),
  };
}

function createMcpInstance() {
  const server = new McpServer({
    name: "Orchestra MCP",
    version: "2.0.0",
  });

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
  token: string;
  error?: string;
} {
  const token = getMcpAuthToken();
  if (isServerRunning && httpServer) {
    return { success: true, port: currentServerPort, token };
  }

  try {
    currentServerPort = port;
    const app = express();
    app.use(express.json());

    app.use((req, res, next) => {
      const authHeader = req.headers.authorization;
      const customHeader = req.headers["x-mcp-token"];
      const queryToken = req.query.token;

      let requestToken: string | undefined;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        requestToken = authHeader.substring(7).trim();
      } else if (typeof customHeader === "string") {
        requestToken = customHeader.trim();
      } else if (typeof queryToken === "string") {
        requestToken = queryToken.trim();
      }

      if (!requestToken || requestToken !== token) {
        res.status(401).json({
          error: "Unauthorized: Invalid or missing authentication token",
        });
        return;
      }
      next();
    });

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
    return { success: true, port: currentServerPort, token };
  } catch (err: unknown) {
    isServerRunning = false;
    httpServer = null;
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, port: currentServerPort, token, error: message };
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
