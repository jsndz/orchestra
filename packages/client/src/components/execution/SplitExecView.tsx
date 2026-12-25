import { useState } from "react";
import ExecGraph from "./ExecGraph";
import TerminalPage from "./TerminalView";
import { useTerminalStore } from "@/store/useTerminalStore";
import { useTasks } from "@/hooks/useTasks";

export default function SplitExecView() {
  const { data } = useTasks();
  const tasks = data?.tasks ?? [];
  const dependencies = data?.dependencies ?? [];

  const terminals = useTerminalStore((s) => s.terminals);
  const terminalList = Object.values(terminals);

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedTerminalId, setSelectedTerminalId] = useState<string | null>(null);

  const handleNodeClick = (taskId: string) => {
    setSelectedTaskId(taskId);
    const task = tasks.find((tk) => tk.id === taskId);
    if (!task) return;
    const match = terminalList.find(
      (t) => t.name === task.name || t.id === task.id || t.id.includes(task.id),
    );
    if (match) setSelectedTerminalId(match.id);
  };

  return (
    <div className="flex-1 flex flex-col md:flex-row h-full w-full overflow-hidden bg-background">
      {/* Left Pane: Live Flow */}
      <div className="flex-1 border-b md:border-b-0 md:border-r border-white/10 relative min-h-[260px]">
        <div className="absolute top-3 left-3 z-20 flex items-center gap-2 bg-card/85 border border-white/10 px-2.5 py-1 text-[11px] font-sans text-muted-foreground backdrop-blur-md">
          <span className="w-1.5 h-1.5 bg-accent animate-pulse" />
          <span className="text-foreground font-semibold">Live Flow</span>
          <span className="hidden sm:inline">• Click a step to view logs</span>
        </div>
        <ExecGraph
          apiData={{ tasks, dependencies }}
          selectedId={selectedTaskId}
          onNodeClick={handleNodeClick}
        />
      </div>

      {/* Right Pane: Single Unified TerminalView */}
      <div className="flex-1 flex flex-col min-h-[260px] min-w-0 overflow-hidden bg-[#09090b]">
        <TerminalPage
          selectedTerminalId={selectedTerminalId}
          onSelectTerminal={setSelectedTerminalId}
        />
      </div>
    </div>
  );
}
