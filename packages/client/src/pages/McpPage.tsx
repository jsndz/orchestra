import { useEffect, useRef, useState } from "react";
import { Check, Copy, Play, Plug, Square } from "lucide-react";
import { Button } from "@/components/ui/button";

type ClientTab = "claude" | "cursor" | "vscode" | "cli";

const MCP_TOOLS = [
  {
    name: "create_workflow",
    params: "name, workspacePath?, workflowId?",
    description:
      "Create an empty draft workflow visible live in the UI before adding tasks.",
  },
  {
    name: "add_task",
    params: "workflowId, id, name, command, cwd?, type?, dependsOn?",
    description:
      "Add or update a task on a draft workflow. Nodes appear live in the graph.",
  },
  {
    name: "add_dependency",
    params: "workflowId, from, to",
    description:
      "Add a dependency edge between tasks in a draft workflow live.",
  },
  {
    name: "start_workflow",
    params: "workflowId",
    description:
      "Validate, plan, and start executing a draft workflow.",
  },
  {
    name: "submit_workflow",
    params: "name, tasks[], workflowId?, workspacePath?",
    description:
      "Submit a complete workflow definition with task dependencies and start execution.",
  },
  {
    name: "list_workflows",
    params: "none",
    description: "List all workflows along with their running state.",
  },
  {
    name: "get_plan",
    params: "workflowId",
    description: "Retrieve the computed execution plan for a workflow.",
  },
  {
    name: "get_logs",
    params: "workflowId, taskId?",
    description:
      "Read captured output logs for a workflow or an individual task.",
  },
  {
    name: "stop_workflow",
    params: "workflowId",
    description: "Stop an actively running workflow cleanly.",
  },
];

export default function McpPage() {
  const [running, setRunning] = useState(false);
  const [port, setPort] = useState(3030);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeClient, setActiveClient] = useState<ClientTab>("claude");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const refreshStatus = async () => {
    if (!window.api?.mcpServerStatus) return;
    try {
      const res = await window.api.mcpServerStatus();
      setRunning(res.running);
      setPort(res.port || 3030);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    refreshStatus();
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const url = `http://127.0.0.1:${port}/mcp`;

  const clientConfigs: Record<
    ClientTab,
    { label: string; title: string; snippet: string; instructions: string }
  > = {
    claude: {
      label: "Claude",
      title: "Claude Code CLI",
      snippet: `claude mcp add --transport http orchestra ${url}`,
      instructions:
        "Run this command in your terminal to register Orchestra with Claude Code. Restart your session if already open.",
    },
    cursor: {
      label: "Cursor",
      title: ".cursor/mcp.json",
      snippet: JSON.stringify(
        {
          mcpServers: {
            orchestra: {
              url,
            },
          },
        },
        null,
        2,
      ),
      instructions:
        "Save this configuration to .cursor/mcp.json in your project root (or global Cursor MCP settings).",
    },
    vscode: {
      label: "VS Code",
      title: ".vscode/mcp.json",
      snippet: JSON.stringify(
        {
          servers: {
            orchestra: {
              type: "http",
              url,
            },
          },
        },
        null,
        2,
      ),
      instructions:
        "Save this configuration to .vscode/mcp.json in your workspace to expose Orchestra tools in VS Code agent mode.",
    },
    cli: {
      label: "CLI",
      title: "Antigravity CLI / Stdio",
      snippet: `agy mcp add orchestra ${url}`,
      instructions:
        "Registers Orchestra's local HTTP endpoint with Antigravity CLI. You can also run `orchestra-mcp` for stdio transport.",
    },
  };

  const activeConfig = clientConfigs[activeClient];

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleToggleServer = async () => {
    setLoading(true);
    setError(null);
    try {
      if (running) {
        const res = await window.api?.mcpServerStop?.();
        if (res?.success) setRunning(false);
        else setError(res?.error || "Failed to stop server");
      } else {
        const res = await window.api?.mcpServerStart?.(port);
        if (res?.success) {
          setRunning(true);
          setPort(res.port);
        } else {
          setError(res?.error || "Failed to start server");
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-background">
      <div className="h-10 bg-card/60 border-b border-white/10 px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase font-bold tracking-wider text-foreground">
          <Plug className="w-3.5 h-3.5 text-accent" />
          <span>MCP</span>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-mono font-bold uppercase border tabular-nums ${
            running
              ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-400"
              : "bg-white/5 border-white/15 text-muted-foreground"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 ${running ? "bg-emerald-400" : "bg-zinc-500"}`}
          />
          {running ? `LIVE :${port}` : "OFFLINE"}
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-6 py-10 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/10">
            <div className="space-y-2 max-w-xl">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Orchestra MCP
              </h1>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Orchestra exposes a local Model Context Protocol server so AI tools like Claude, Cursor, and VS Code can create workflows, start tasks, inspect plans, and read live logs directly on your machine.
              </p>
            </div>

            <Button
              size="sm"
              variant={running ? "outline" : "default"}
              disabled={loading}
              onClick={handleToggleServer}
              className={`h-8 rounded-none font-mono text-[10px] font-bold uppercase tracking-wider px-4 flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-[0.96] transition-[transform,color,border-color,background-color] ${
                running
                  ? "border-white/20 text-foreground hover:border-red-500/50 hover:text-red-400"
                  : "bg-accent text-background hover:bg-accent/90"
              }`}
            >
              {running ? (
                <>
                  <Square className="w-2.5 h-2.5 fill-current" />
                  <span>Stop Server</span>
                </>
              ) : (
                <>
                  <Play className="w-2.5 h-2.5 fill-current" />
                  <span>Start Server</span>
                </>
              )}
            </Button>
          </div>

          {error && (
            <div className="p-3 bg-red-950/30 border border-red-500/30 text-red-400 text-xs font-mono">
              {error}
            </div>
          )}

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">
                Endpoint
              </h2>
              <span className="text-[10px] font-mono text-muted-foreground">
                Local loopback only
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-card border border-white/10 font-mono text-xs">
              <span className="text-accent truncate tabular-nums">{url}</span>
              <button
                type="button"
                onClick={() => handleCopy("url", url)}
                className="text-[10px] uppercase text-muted-foreground hover:text-foreground inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
              >
                {copiedKey === "url" ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span className="text-emerald-400">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">
                Connect AI Client
              </h2>

              <div className="flex items-center border border-white/10 bg-card/50 font-mono text-[10px]">
                {(Object.keys(clientConfigs) as ClientTab[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveClient(key)}
                    className={`px-3 py-1.5 uppercase font-bold tracking-wider transition-colors cursor-pointer ${
                      activeClient === key
                        ? "bg-accent text-background"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {clientConfigs[key].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border border-white/10 bg-card">
              <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
                <span className="text-[11px] font-mono text-muted-foreground">
                  {activeConfig.title}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(activeClient, activeConfig.snippet)}
                  className="text-[10px] font-mono uppercase text-accent hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === activeClient ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy Config</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 bg-black text-xs font-mono text-foreground/90 overflow-x-auto leading-relaxed">
                <code>{activeConfig.snippet}</code>
              </pre>
              <div className="px-4 py-2.5 border-t border-white/10 text-xs text-muted-foreground">
                {activeConfig.instructions}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">
              Available Tools ({MCP_TOOLS.length})
            </h2>

            <div className="border-t border-b border-white/10 divide-y divide-white/10">
              {MCP_TOOLS.map((tool) => (
                <div
                  key={tool.name}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-3">
                      <code className="text-xs font-mono font-bold text-accent">
                        {tool.name}
                      </code>
                      <span className="text-[10px] font-mono text-muted-foreground/70 truncate">
                        ({tool.params})
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {tool.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
