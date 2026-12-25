import { Handle, Position } from "reactflow";
import { Server, Briefcase, Terminal, RefreshCw } from "lucide-react";

export default function CustomNode({ data, selected }: any) {
  if (!data) return null;
  const isService = data.type === "service";
  const Icon = isService ? Server : Briefcase;

  // Derive readiness check label
  let readyLabel: string | null = null;
  if (data.ready) {
    if (data.ready.kind === "port") readyLabel = `:${data.ready.port}`;
    else if (data.ready.kind === "http") readyLabel = `HTTP ${data.ready.code || 200}`;
    else if (data.ready.kind === "log") readyLabel = "LOG MATCH";
    else if (data.ready.kind === "exit") readyLabel = "EXIT 0";
  }

  return (
    <div
      className={`min-w-[280px] max-w-[340px] bg-card border transition-all select-none ${
        selected
          ? "border-accent ring-1 ring-accent/40 shadow-[0_0_20px_rgba(225,244,243,0.15)]"
          : "border-white/10 hover:border-white/30 shadow-[0_4px_12px_rgba(0,0,0,0.4)]"
      }`}
      style={{ borderRadius: 0 }}
    >
      {/* Target Handle (Left Port) */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2.5 !h-2.5 !rounded-none !bg-card !border !border-accent/60 hover:!border-accent hover:!bg-accent hover:!scale-125 !transition-all !-left-[5px] !z-20 !cursor-crosshair"
      />

      {/* Node Header */}
      <div className="px-3 py-2 bg-background/50 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Icon size={13} className={isService ? "text-accent" : "text-muted-foreground"} />
          <span className="text-xs font-mono font-bold tracking-tight text-foreground truncate">
            {data.label}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {data.onwatch && (
            <span className="text-[9px] font-mono px-1 py-0.5 bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center gap-1">
              <RefreshCw size={8} className="animate-spin" style={{ animationDuration: "3s" }} />
              WATCH
            </span>
          )}
          <span
            className={`text-[9px] font-mono px-1.5 py-0.5 border uppercase font-bold tracking-wider ${
              isService
                ? "bg-accent/10 border-accent/30 text-accent"
                : "bg-white/5 border-white/10 text-muted-foreground"
            }`}
          >
            {isService ? "SERVICE" : "JOB"}
          </span>
        </div>
      </div>

      {/* Node Body Details */}
      <div className="p-2.5 space-y-2">
        {/* Working Directory (show trailing folder name instead of truncating the useful end) */}
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
          <span className="text-muted-foreground/60 uppercase shrink-0">CWD</span>
          <span
            className="text-muted-foreground truncate max-w-[210px] text-right"
            style={{ direction: "rtl" }}
            title={data.subLabel || "."}
          >
            <bdi>{data.subLabel || "."}</bdi>
          </span>
        </div>

        {/* Command snippet */}
        {data.command && (
          <div className="px-2 py-1.5 bg-black/60 border border-white/5 flex items-start gap-1.5 font-mono text-[11px]">
            <Terminal size={11} className="mt-0.5 text-accent/60 shrink-0" />
            <code className="text-emerald-400/90 leading-tight break-all line-clamp-2">
              {data.command}
            </code>
          </div>
        )}

        {/* Ready condition tag */}
        {readyLabel && (
          <div className="flex items-center justify-between pt-0.5 text-[10px] font-mono">
            <span className="text-muted-foreground/60 uppercase">Ready When:</span>
            <span className="text-accent/90 font-bold bg-accent/10 px-1.5 py-0.5 border border-accent/20">
              {readyLabel}
            </span>
          </div>
        )}
      </div>

      {/* Source Handle (Right Port) */}
      <Handle
        type="source"
        position={Position.Right}
        className="!w-2.5 !h-2.5 !rounded-none !bg-card !border !border-accent/60 hover:!border-accent hover:!bg-accent hover:!scale-125 !transition-all !-right-[5px] !z-20 !cursor-crosshair"
      />
    </div>
  );
}