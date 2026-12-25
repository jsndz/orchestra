#!/usr/bin/env node

import { randomUUID } from "node:crypto";
import process from "node:process";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  EventBus,
  OutputStore,
  PlanStore,
  Runner,
  Scheduler,
  WorkflowStore,
  processExecutor,
  type Task,
} from "../../shared/dist/node.js";

const bus = new EventBus();
const workflowStore = new WorkflowStore(bus);
const planStore = new PlanStore();
const outputStore = new OutputStore();
const scheduler = new Scheduler(bus, planStore);
const runner = new Runner(bus, workflowStore, outputStore, processExecutor);

workflowStore.setActiveGuard((id) => runner.isRunning(id));
scheduler.start();
runner.start();

async function main() {
  const server = new McpServer({
    name: "Orchestra MCP",
    version: "2.0.0",
  });

  server.registerTool(
    "submit_workflow",
    {
      description: "Submit a workflow (tasks with dependsOn) to Orchestra and start execution.",
      inputSchema: {
        workflowId: z.string().optional(),
        name: z.string(),
        tasks: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            command: z.string(),
            cwd: z.string().optional(),
            type: z.enum(["job", "service"]).optional(),
            dependsOn: z.array(z.string()).optional(),
            retries: z.number().int().min(0).optional(),
          }),
        ),
      },
    },
    async ({ workflowId, name, tasks }) => {
      const id = workflowId || randomUUID();
      const normalizedTasks: Task[] = tasks.map((t) => ({
        id: t.id,
        name: t.name,
        command: t.command,
        cwd: t.cwd || process.cwd(),
        dependsOn: t.dependsOn || [],
        type: t.type || "job",
        status: "idle",
        retries: t.retries,
        watch: false,
      }));
      const def = workflowStore.submit({
        id,
        name,
        tasks: normalizedTasks,
        createdAt: Date.now(),
      });
      return {
        content: [{ type: "text", text: JSON.stringify({ workflowId: def.id, name: def.name }) }],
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
          text: JSON.stringify(planStore.get(workflowId) ?? null),
        },
      ],
    }),
  );

  server.registerTool(
    "get_logs",
    {
      description: "Get captured output logs for a workflowId (optionally filtered by taskId).",
      inputSchema: { workflowId: z.string(), taskId: z.string().optional() },
    },
    async ({ workflowId, taskId }) => {
      const data = taskId
        ? outputStore.getTaskLogs(workflowId, taskId)
        : outputStore.getWorkflowLogs(workflowId);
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
          text: JSON.stringify({ ok: runner.requestStop(workflowId) }),
        },
      ],
    }),
  );

  server.registerTool(
    "list_workflows",
    {
      description: "List all submitted workflows and their running state.",
      inputSchema: {},
    },
    async () => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(
            workflowStore.list().map((d) => ({
              id: d.id,
              name: d.name,
              taskCount: d.tasks.length,
              running: runner.isRunning(d.id),
            })),
          ),
        },
      ],
    }),
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[Orchestra MCP] Server running on stdio transport");
}

main().catch((err) => {
  console.error("[Orchestra MCP] Fatal error:", err);
  process.exit(1);
});
