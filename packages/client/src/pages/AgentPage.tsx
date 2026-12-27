import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Bot, Check, Copy, Play, Plug, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/common/Toast";

export default function AgentPage() {
  const navigate = useNavigate();

  const [mcpRunning, setMcpRunning] = useState(false);
  const [mcpPort, setMcpPort] = useState(3030);
  const [mcpLoading, setMcpLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const mcpUrl = `http://127.0.0.1:${mcpPort}/mcp`;
  const claudeAddCmd = `claude mcp add --transport http orchestra ${mcpUrl}`;
  const agyAddCmd = `agy mcp add orchestra ${mcpUrl}`;

  const setupPrompt = `Analyze this project and use the Orchestra MCP server (${mcpUrl}) to set up a local development workflow.

1. Inspect the repository (package.json, docker-compose, Procfile, migrations, etc.) to identify the services and setup jobs needed to run locally.
2. Call submit_workflow with the ordered tasks and dependsOn links (services vs jobs, with cwd and commands).
3. Use get_plan to verify the execution plan and get_logs if any task fails.
4. Report the workflowId and a brief summary of what was configured.`;

  const refreshMcp = async () => {
    if (!window.api?.mcpServerStatus) return;
    try {
      const res = await window.api.mcpServerStatus();
      setMcpRunning(res.running);
      setMcpPort(res.port || 3030);
    } catch {}
  };

  useEffect(() => {
    refreshMcp();
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const copyText = (key: string, text: string, message: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success(message);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleToggleMcp = async () => {
    setMcpLoading(true);
    try {
      if (mcpRunning) {
        const res = await window.api?.mcpServerStop?.();
        if (res?.success) setMcpRunning(false);
      } else {
        const res = await window.api?.mcpServerStart?.(mcpPort);
        if (res?.success) {
          setMcpRunning(true);
          setMcpPort(res.port);
        }
      }
    } finally {
      setMcpLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-background">
      <div className="h-10 bg-card/60 border-b border-white/10 px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase font-bold tracking-wider text-foreground">
          <Bot className="w-3.5 h-3.5 text-accent" />
          <span>AI Agent</span>
        </div>

        <button
          type="button"
          onClick={() => navigate("/mcp")}
          className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground hover:text-accent flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plug className="w-3 h-3" />
          <span>Full MCP Setup</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-6 py-10 space-y-10">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Set up workflows with your AI agent
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Connect Claude Code, Antigravity CLI, Cursor, or VS Code to Orchestra's local MCP server, then paste the prompt below in your project directory.
            </p>
          </div>

          <section className="space-y-3 pb-8 border-b border-white/10">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-mono font-bold uppercase tracking-wider text-foreground">
                1. Add MCP Server
              </h2>

              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-mono font-bold uppercase border tabular-nums ${
                    mcpRunning
                      ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-400"
                      : "bg-white/5 border-white/15 text-muted-foreground"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 ${mcpRunning ? "bg-emerald-400" : "bg-zinc-500"}`}
                  />
                  {mcpRunning ? `LIVE :${mcpPort}` : "OFFLINE"}
                </span>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={mcpLoading}
                  onClick={handleToggleMcp}
                  className="h-6 px-2.5 rounded-none border-white/15 font-mono text-[10px] uppercase cursor-pointer flex items-center gap-1"
                >
                  {mcpRunning ? (
                    <>
                      <Square className="w-2 h-2 fill-current" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-2 h-2 fill-current" />
                      <span>Start</span>
                    </>
                  )}
                </Button>
              </div>
            </div>

            <div className="space-y-2 font-mono text-xs">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-card border border-white/10">
                <div className="min-w-0">
                  <span className="text-[10px] uppercase text-muted-foreground mr-2">
                    Claude Code
                  </span>
                  <code className="text-foreground/90 break-all">
                    {claudeAddCmd}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    copyText("claude", claudeAddCmd, "Copied Claude command")
                  }
                  className="text-[10px] uppercase text-muted-foreground hover:text-accent inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                >
                  {copiedKey === "claude" ? (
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

              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-card border border-white/10">
                <div className="min-w-0">
                  <span className="text-[10px] uppercase text-muted-foreground mr-2">
                    Antigravity CLI
                  </span>
                  <code className="text-foreground/90 break-all">
                    {agyAddCmd}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    copyText("agy", agyAddCmd, "Copied Antigravity command")
                  }
                  className="text-[10px] uppercase text-muted-foreground hover:text-accent inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                >
                  {copiedKey === "agy" ? (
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

            <button
              type="button"
              onClick={() => navigate("/mcp")}
              className="text-[11px] font-mono text-muted-foreground hover:text-accent inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>Using Cursor or VS Code? View JSON configs</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </section>

          <section className="space-y-3">
            <h2 className="text-[11px] font-mono font-bold uppercase tracking-wider text-foreground">
              2. Copy Workflow Setup Prompt
            </h2>

            <div className="border border-white/15 bg-card">
              <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                  Paste in your project directory
                </span>
                <button
                  type="button"
                  onClick={() =>
                    copyText("setup", setupPrompt, "Setup prompt copied")
                  }
                  className="text-[10px] font-mono uppercase text-accent hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === "setup" ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy Prompt</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 bg-black text-xs font-mono text-foreground/90 whitespace-pre-wrap leading-relaxed">
                <code>{setupPrompt}</code>
              </pre>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
