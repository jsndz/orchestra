import { useEffect, useRef, useState } from "react";
import { Bot, Check, Copy, X, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";

type McpSetupModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

export default function McpSetupModal({ isOpen, onClose }: McpSetupModalProps) {
  const [running, setRunning] = useState(false);
  const [port, setPort] = useState(3030);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<"agy" | "cmd" | "json" | null>(null);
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
    if (isOpen) refreshStatus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!isOpen) return null;

  const url = `http://127.0.0.1:${port}/mcp`;
  const agyCmd = `agy mcp add orchestra ${url}`;
  const claudeCmd = `claude mcp add --transport http orchestra ${url}`;

  const mcpJson = JSON.stringify(
    {
      mcpServers: {
        orchestra: {
          url,
        },
      },
    },
    null,
    2,
  );

  const copyText = (key: "agy" | "cmd" | "json", text: string) => {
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="mcp-setup-title"
    >
      <div
        className="w-full max-w-xl bg-card border border-white/15 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-background/60">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-accent/10 border border-accent/25 text-accent">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="mcp-setup-title"
                  className="text-xs font-mono font-black tracking-widest uppercase text-foreground"
                >
                  Connect AI Agents
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase border tabular-nums ${
                    running
                      ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-400"
                      : "bg-white/5 border-white/15 text-muted-foreground"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 ${running ? "bg-emerald-400 animate-pulse" : "bg-zinc-500"}`}
                  />
                  {running ? `LIVE :${port}` : "OFFLINE"}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Local loopback HTTP server connected directly to your live Orchestra app.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close MCP setup modal"
            className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-white/5 transition-colors cursor-pointer focus-visible:outline-1 focus-visible:outline-accent"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 font-mono text-xs">
          <div className="flex items-center justify-between p-3 bg-background/60 border border-white/10">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Endpoint
              </div>
              <div className="text-xs text-accent truncate mt-0.5">{url}</div>
            </div>

            <Button
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={handleToggleServer}
              className="h-7 rounded-none border-white/15 text-[10px] font-mono uppercase px-3 flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              {running ? (
                <>
                  <Square className="w-2.5 h-2.5 fill-current text-red-400" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Play className="w-2.5 h-2.5 fill-current text-emerald-400" />
                  <span>Start</span>
                </>
              )}
            </Button>
          </div>

          {error && (
            <div className="p-2.5 bg-red-950/30 border border-red-500/30 text-red-400 text-[11px] font-sans">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                Antigravity CLI (1 Command)
              </span>
              <button
                type="button"
                onClick={() => copyText("agy", agyCmd)}
                className="text-[10px] uppercase text-accent hover:underline flex items-center gap-1 cursor-pointer"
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
            <pre className="p-3 bg-black border border-white/10 text-[11px] text-accent overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">
              <code>{agyCmd}</code>
            </pre>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                Claude Code (1 Command)
              </span>
              <button
                type="button"
                onClick={() => copyText("cmd", claudeCmd)}
                className="text-[10px] uppercase text-accent hover:underline flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === "cmd" ? (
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
            <pre className="p-3 bg-black border border-white/10 text-[11px] text-emerald-400 overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">
              <code>{claudeCmd}</code>
            </pre>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">
                Cursor / Antigravity (.mcp.json)
              </span>
              <button
                type="button"
                onClick={() => copyText("json", mcpJson)}
                className="text-[10px] uppercase text-accent hover:underline flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === "json" ? (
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
            <pre className="p-3 bg-black border border-white/10 text-[11px] text-accent/90 overflow-x-auto leading-relaxed">
              <code>{mcpJson}</code>
            </pre>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-white/10 bg-background/50 flex items-center justify-between text-[10px] font-mono text-muted-foreground">
          <span>Auto-starts on launch • Bound to 127.0.0.1 loopback</span>
          <Button
            size="sm"
            variant="outline"
            onClick={onClose}
            className="h-7 rounded-none text-[10px] uppercase font-mono border-white/15 cursor-pointer"
          >
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
