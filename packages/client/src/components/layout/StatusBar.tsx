import { Cpu } from "lucide-react";
import { useSystemStats } from "@/hooks/useTasks";
import { useExecutionStore } from "@/store/useExecutionStore";
import { useTerminalStore } from "@/store/useTerminalStore";

export default function StatusBar() {
  const { data: systemStats } = useSystemStats();
  const globalState = useExecutionStore((s) => s.globalState);
  const terminalCount = useTerminalStore((s) => Object.keys(s.terminals).length);

  return (
    <footer className="w-full h-7 bg-background border-t border-white/10 px-4 flex items-center justify-between text-[10px] font-mono text-muted-foreground shrink-0 select-none z-40">
      <div className="flex items-center gap-4 min-w-0">
        {systemStats ? (
          <>
            <div className="flex items-center gap-1.5 truncate tabular-nums">
              <Cpu size={11} className="text-accent shrink-0" />
              <span className="truncate">{systemStats.cpuCores} Cores</span>
            </div>
            <span className="hidden sm:inline text-white/10">|</span>
            <span className="hidden sm:inline tabular-nums">
              Load: {systemStats.loadAvg.map((l: number) => l.toFixed(2)).join(", ")}
            </span>
            <span className="hidden md:inline text-white/10">|</span>
            <span className="hidden md:inline tabular-nums">
              RAM: {((systemStats.usedMem / systemStats.totalMem) * 100).toFixed(1)}%
            </span>
          </>
        ) : (
          <span>Telemetry connecting...</span>
        )}
      </div>

      <div className="flex items-center gap-4 shrink-0">
        <span className="text-muted-foreground/70 tabular-nums">
          {terminalCount} {terminalCount === 1 ? "stream" : "streams"}
        </span>
        <span className="uppercase tracking-wider text-foreground/80">
          {globalState}
        </span>
        {systemStats && (
          <span className="hidden sm:inline text-muted-foreground/60">
            {systemStats.platform}
          </span>
        )}
      </div>
    </footer>
  );
}
