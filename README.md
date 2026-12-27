# Orchestra

[![CI](https://github.com/jsndz/orchestra/actions/workflows/ci.yml/badge.svg)](https://github.com/jsndz/orchestra/actions/workflows/ci.yml)
[![Build Desktop Apps](https://github.com/jsndz/orchestra/actions/workflows/build.yml/badge.svg)](https://github.com/jsndz/orchestra/actions/workflows/build.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Local First](https://img.shields.io/badge/Architecture-Local--First-emerald.svg)](#project-structure)

Orchestra is a local-first desktop application for orchestrating local development workflows. **Everything runs directly on your machine.**

When working on modern projects, you often need to start multiple services and setup jobs in the right order—a database, migrations, an API server, and a frontend dev server. Orchestra lets you model those tasks and dependencies as a DAG, inspect the execution plan, run them with live terminal output and logs, or hand the whole setup to an AI agent over MCP.

## Features

- **Visual DAG Editor:** Map tasks (one-shot `job` or long-running `service`), connect dependencies, auto-layout, and inspect cycles, critical paths, terminal nodes, and unreachable tasks.
- **Event-Driven Core Engine:** Modular runtime built in `packages/shared` (`EventBus`, `WorkflowStore`, `PlanStore`, `OutputStore`, `Scheduler`, `Runner`, `TaskLogger`, `FileWatcher`).
- **Two-Way YAML Sync & Importers:** Edit workflows live as YAML, import/export `.yaml` files, start from bundled templates, or auto-import from `package.json`, `Procfile`, and `docker-compose`.
- **Live Execution & Logs:** Run workflows with ordered parallel levels, retries, timeouts, readiness checks, file watching, and per-task log streaming.
- **Built-in AI Agent & MCP Server:** Streamable HTTP MCP server starts automatically on `http://127.0.0.1:3030/mcp` alongside a standalone stdio CLI (`orchestra-mcp`).

---

## MCP (Model Context Protocol) Integration

Orchestra exposes a local-only **Model Context Protocol (MCP)** server so AI agents (Claude Code, Antigravity CLI, Cursor, VS Code) can submit workflows, inspect computed execution plans, read task logs, and stop running workflows.

### Available MCP Tools (9 Tools)

| Tool | Parameters | Description |
| :--- | :--- | :--- |
| `create_workflow` | `name`, `workspacePath?`, `workflowId?` | Create an empty draft workflow visible live in the UI |
| `add_task` | `workflowId`, `id`, `name`, `command`, `cwd?`, `type?`, `dependsOn?` | Add or update a task on a draft workflow (live UI update) |
| `add_dependency` | `workflowId`, `from`, `to` | Add a dependency edge between tasks on a draft workflow (live UI update) |
| `start_workflow` | `workflowId` | Validate, plan, and start executing a draft workflow |
| `submit_workflow` | `name`, `tasks[]`, `workflowId?`, `workspacePath?` | Submit a complete workflow definition (tasks with `dependsOn`) and start execution |
| `list_workflows` | *(none)* | List all workflows and their running state |
| `get_plan` | `workflowId` | Retrieve the computed execution plan for a workflow |
| `get_logs` | `workflowId`, `taskId?` | Read captured output logs for a workflow or a specific task |
| `stop_workflow` | `workflowId` | Stop an actively running workflow cleanly |

### Connecting your AI Assistant

Orchestra supports two local MCP transports:

1. **Streamable HTTP (Desktop App):** Automatically started on `http://127.0.0.1:3030/mcp` (loopback only, can be started/stopped from the **AI Agent** or **MCP** pages).
2. **Stdio Transport (CLI):** Standalone `orchestra-mcp` binary in `packages/mcp-cli`.

#### Claude Code

```bash
claude mcp add --transport http orchestra http://127.0.0.1:3030/mcp
```

#### Antigravity CLI

```bash
agy mcp add orchestra http://127.0.0.1:3030/mcp
```

#### Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "orchestra": {
      "url": "http://127.0.0.1:3030/mcp"
    }
  }
}
```

#### VS Code (`.vscode/mcp.json`)

```json
{
  "servers": {
    "orchestra": {
      "type": "http",
      "url": "http://127.0.0.1:3030/mcp"
    }
  }
}
```

#### Stdio (`orchestra-mcp`)

```json
{
  "mcpServers": {
    "orchestra": {
      "command": "orchestra-mcp"
    }
  }
}
```

---

## Tech Stack

- **Shell:** [Electron](https://www.electronjs.org/)
- **Frontend:** [React](https://reactjs.org/) + [TypeScript](https://www.typescriptlang.org/) + [Vite](https://vitejs.dev/)
- **Styling:** [Tailwind CSS 4](https://tailwindcss.com/) + [shadcn/ui](https://ui.shadcn.com/)
- **State & Data:** [Zustand](https://github.com/pmndrs/zustand) + TanStack Query
- **Execution Engine:** Node.js child processes + [`node-pty`](https://github.com/microsoft/node-pty)
- **Visualization:** [React Flow](https://reactflow.dev/)
- **MCP:** [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk) (Streamable HTTP & Stdio) + Express + Zod

## Project Structure

```text
orchestra/
├── packages/
│   ├── shared/             # Core event-driven engine (EventBus, WorkflowStore, Scheduler, Runner, YAML, graph)
│   ├── electron/           # Electron main process, IPC handlers, MCP HTTP server, and preload script
│   ├── client/             # React desktop UI (Home, Workflows, Run, AI Agent, MCP, Templates, Settings)
│   ├── mcp-cli/            # Standalone stdio MCP server (`orchestra-mcp`)
│   └── web/                # Companion Next.js web showcase
├── templates/              # Sample workflow YAML templates
├── docs/                   # Architecture & reference docs
├── tests/                  # Core engine, graph, and YAML roundtrip test suite
└── assets/                 # Application icons and static resources
```

## Prerequisites

- **Node.js:** 22.6.0 or higher
- **npm:** 10.x or higher
- **Platforms:** Linux, macOS, Windows

## Installation

Install dependencies for all workspace packages:

```bash
npm install
```

## Development

Run the frontend dev server and Electron desktop app concurrently:

1. **Frontend Dev Server:**

   ```bash
   npm run client:dev
   ```

2. **Electron App:** (in a new terminal)

   ```bash
   npm start
   ```

Electron loads the frontend from `http://localhost:6080` in development mode.

## Building & Packaging

```bash
npm run shared:build     # Build shared core engine
npm run mcp-cli:build    # Build shared + stdio MCP server
npm run electron:build   # Build shared + Electron main process
npm run client:build     # Build React renderer
npm run build            # Build shared, mcp-cli, electron, and client
npm run dist             # Build everything and package with electron-builder
```

Distributables are generated in the `dist/` directory.

## Scripts

### Root Project

- `npm start`: Builds Electron and launches the desktop app.
- `npm run dev`: Starts the client Vite dev server.
- `npm run electron:watch`: Watches and recompiles Electron TypeScript sources.
- `npm run build`: Builds `shared`, `mcp-cli`, `electron`, and `client`.
- `npm run dist`: Builds and packages platform distributables via `electron-builder`.
- `npm test`: Builds `shared`, `mcp-cli`, `electron` and runs `node --experimental-strip-types --test tests/*.test.ts`.
- `npm run web:dev` / `npm run web:build`: Develop or build the companion web app.

### Client Project (`packages/client`)

- `npm run dev`: Starts the Vite development server.
- `npm run build`: Generates the production frontend bundle.
- `npm run lint`: Runs ESLint.
- `npm run typecheck`: Validates TypeScript types.

## Documentation

See [`docs/`](docs/) for deeper architectural notes:

- [Index](docs/index.md)
- [Design](docs/design.md)
- [Event Bus](docs/eventbus.md)
- [Logs](docs/logs.md)
- [MCP Reference](docs/mcp-reference.md)

## License

This project is licensed under the [MIT License](LICENSE).
