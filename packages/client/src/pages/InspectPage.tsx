import { Activity } from "lucide-react";
import AnalysisPanel from "@/components/analysis/AnalysisPanel";
import { useTasks } from "@/hooks/useTasks";

export default function InspectPage() {
  const { data } = useTasks();
  const tasks = data?.tasks ?? [];

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-background">
      <div className="h-9 bg-card/60 border-b border-white/10 px-4 flex items-center gap-2 shrink-0 font-mono text-[10px] uppercase font-bold tracking-wider text-accent">
        <Activity className="w-3.5 h-3.5" />
        <span>Workflow Analysis</span>
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        <AnalysisPanel tasks={tasks} />
      </div>
    </div>
  );
}
