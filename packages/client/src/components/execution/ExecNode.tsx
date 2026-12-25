import { Handle, Position } from "reactflow";
import { Server, Briefcase, Terminal, ExternalLink, CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { TaskStatus } from "@/types";
import { useResourceStore } from "@/store/useResourceStore";

const stateConfig: Record<
  TaskStatus,
  { border: string; bg: string; text: string; label: string; glow: boolean }
> = {
  idle: {
    border: "border-white/10",
    bg: "bg-card/40",
    text: "text-muted-foreground",
    label: "IDLE",
    glow: false,
  },
  starting: {
    border: "border-amber-400",
    bg: "bg-amber-950/20",
    text: "text-amber-400",
    label: "STARTING",
    glow: true,
  },
  ready: {
    border: "border-emerald-400",
    bg: "bg-emerald-950/20",
    text: "text-emerald-400",
    label: "READY",
    glow: false,
  },
  running: {
    border: "border-sky-400",
    bg: "bg-sky-950/20",
    text: "text-sky-400",
    label: "RUNNING",
    glow: true,
  },
  completed: {
    border: "border-emerald-500",
    bg: "bg-emerald-950/30",
    text: "text-emerald-400",
    label: "COMPLETED",
    glow: false,
  },
  failed: {
    border: "border-red-500",
    bg: "bg-red-950/30",
    text: "text-red-400",
    label: "FAILED",
    glow: true,
  },
  stopped: {
    border: "border-zinc-600",
    bg: "bg-zinc-950/40",
    text: "text-zinc-400",
    label: "STOPPED",
    glow: false,
  },
};

export default function ExecNode({ data }: any) {
  const isService = data.type === "service";
  const state = (data.state as TaskStatus) || "idle";
  const config = stateConfig[state] || stateConfig.idle;
  const Icon = isService ? Server : Briefcase;

  const stats = useResourceStore((s) => s.resources[data.id]);

  const isCpuDanger = stats && stats.cpu > 80;
  const isCpuWarning = stats && stats.cpu > 40 && stats.cpu <= 80;
  const isMemDanger = stats && stats.memory > 500;
  const isMemWarning = stats && stats.memory > 200 && stats.memory <= 500;

  const portNumber = data.ready?.kind === "port" ? data.ready.port : null;
  const httpUrl = data.ready?.kind === "http" ? data.ready.url : null;
  const launchableUrl = portNumber ? `http://localhost:${portNumber}` : httpUrl;

  const openUrl = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!launchableUrl) return;
    if (window.api?.openExternal) {
      window.api.openExternal(launchableUrl);
    } else {
      window.open(launchableUrl, "_blank");
    }
  };

  return (
    <div
      className={`min-w-[280px] max-w-[340px] bg-card border transition-all duration-200 select-none ${
        config.border
      } ${
        data.isSelected
          ? "ring-2 ring-accent shadow-[0_0_20px_rgba(225,244,243,0.25)] scale-[1.02]"
          : "hover:border-white/30 shadow-[0_4px_12px_rgba(0,0,0,0.5)]"
      } ${config.glow ? "shadow-[0_0_15px_rgba(56,189,248,0.2)]" : ""}`}
      style={{ borderRadius: 0 }}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="w-3 h-3 !rounded-none !bg-background !border-2 !border-inherit -left-1.5"
      />

      {/* Header */}
      <div className="px-3 py-2 bg-background/60 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Icon size={13} className={isService ? "text-accent" : "text-muted-foreground"} />
          <span className="text-xs font-mono font-bold uppercase tracking-tight text-foreground truncate">
            {data.label}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {state === "running" && <Loader2 size={10} className="animate-spin text-sky-400" />}
          {state === "ready" && <CheckCircle2 size={11} className="text-emerald-400" />}
          {state === "failed" && <XCircle size={11} className="text-red-400" />}
          <span
            className={`text-[9px] font-mono px-1.5 py-0.5 border uppercase font-bold tracking-wider ${config.border} ${config.text} ${config.bg}`}
          >
            {config.label}
          </span>
        </div>
      </div>

      {/* Body Details */}
      <div className="p-2.5 space-y-2">
        {/* Working Directory */}
        <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
          <span className="opacity-60 uppercase">DIR:</span>
          <span className="truncate max-w-[190px]">{data.subLabel || "."}</span>
        </div>

        {/* Live Resource Telemetry (CPU & RAM) */}
        {stats && (
          <div className="px-2 py-1 bg-black/60 border border-white/5 flex items-center justify-between text-[10px] font-mono">
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground/60 uppercase text-[9px]">CPU</span>
              <span
                className={`font-bold ${
                  isCpuDanger ? "text-red-400" : isCpuWarning ? "text-amber-400" : "text-foreground"
                }`}
              >
                {stats.cpu.toFixed(1)}%
              </span>
            </div>
            <div className="w-[1px] h-3 bg-white/10" />
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground/60 uppercase text-[9px]">RAM</span>
              <span
                className={`font-bold ${
                  isMemDanger ? "text-red-400" : isMemWarning ? "text-amber-400" : "text-foreground"
                }`}
              >
                {stats.memory.toFixed(0)} MB
              </span>
            </div>
          </div>
        )}

        {/* Command */}
        {data.command && (
          <div className="px-2 py-1.5 bg-black/80 border border-white/5 flex items-start gap-1.5 font-mono text-[11px]">
            <Terminal size={11} className="mt-0.5 text-accent/60 shrink-0" />
            <code className="text-emerald-400/90 leading-tight break-all line-clamp-1">
              {data.command}
            </code>
          </div>
        )}

        {/* Clickable Localhost Port Link */}
        {launchableUrl && (state === "ready" || state === "running") && (
          <button
            onClick={openUrl}
            className="w-full mt-1 px-2 py-1 bg-emerald-950/20 hover:bg-emerald-900/30 border border-emerald-500/30 text-emerald-400 font-mono text-[10px] font-bold uppercase flex items-center justify-between transition-colors cursor-pointer"
          >
            <span>Open {launchableUrl}</span>
            <ExternalLink size={10} />
          </button>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="w-3 h-3 !rounded-none !bg-background !border-2 !border-inherit -right-1.5"
      />
    </div>
  );
}