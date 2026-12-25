import { useState } from "react";
import { Activity, FileBarChart2 } from "lucide-react";
import AnalysisPanel from "@/components/analysis/AnalysisPanel";
import { ReportPage } from "@/pages/ReportPage";
import { useTasks } from "@/hooks/useTasks";

type InspectTab = "report" | "analysis";

interface InspectPageProps {
  defaultTab?: InspectTab;
}

export default function InspectPage({ defaultTab = "report" }: InspectPageProps) {
  const [tab, setTab] = useState<InspectTab>(defaultTab);
  const { data } = useTasks();
  const tasks = data?.tasks ?? [];

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-background">
      {/* Sub-navigation tabs */}
      <div className="h-10 bg-card/60 border-b border-white/10 px-4 flex items-center gap-1 shrink-0 font-mono text-[11px]">
        <button
          type="button"
          onClick={() => setTab("report")}
          className={`h-full px-3 flex items-center gap-1.5 border-b-2 uppercase font-bold tracking-wider transition-colors cursor-pointer ${
            tab === "report"
              ? "border-accent text-accent"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <FileBarChart2 className="w-3.5 h-3.5" />
          <span>Run Report</span>
        </button>

        <button
          type="button"
          onClick={() => setTab("analysis")}
          className={`h-full px-3 flex items-center gap-1.5 border-b-2 uppercase font-bold tracking-wider transition-colors cursor-pointer ${
            tab === "analysis"
              ? "border-accent text-accent"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Analysis</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        {tab === "report" ? <ReportPage embedded /> : <AnalysisPanel tasks={tasks} />}
      </div>
    </div>
  );
}
