import { useTasks } from "@/hooks/useTasks";
import { useWorkflowStore } from "@/store/useAppStore";
import { useResourceStore } from "@/store/useResourceStore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Server,
  Briefcase,
  Download,
} from "lucide-react";
import { toast } from "@/components/common/Toast";

export const ReportPage = ({ embedded = false }: { embedded?: boolean } = {}) => {
  const workflowName = useWorkflowStore((s) => s.workflowName);
  const { data } = useTasks();
  const tasks = data?.tasks ?? [];
  const resources = useResourceStore((s) => s.resources);

  const completedJobs = tasks.filter((t) => t.type === "job" && t.status === "completed").length;
  const readyServices = tasks.filter((t) => t.type === "service" && (t.status === "ready" || t.status === "running")).length;
  const failedTasks = tasks.filter((t) => t.status === "failed").length;

  const exportReport = () => {
    const reportData = {
      workflow: workflowName,
      timestamp: new Date().toISOString(),
      summary: {
        totalSteps: tasks.length,
        completedJobs,
        readyServices,
        failedTasks,
      },
      steps: tasks.map((t) => ({
        id: t.id,
        name: t.name,
        type: t.type,
        status: t.status,
        command: t.command,
        cwd: t.cwd,
        resources: resources[t.id] || null,
      })),
    };

    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${workflowName}-report.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Execution report exported");
  };

  return (
    <div className={`flex flex-col ${embedded ? "h-full" : "h-screen"} bg-background font-sans select-none overflow-hidden`}>
      {/* REPORT CONTENT BODY */}
      <div className="flex-1 overflow-y-auto p-6 md:p-10 max-w-5xl mx-auto w-full space-y-8">
        {/* Title & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Run Report
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Status, exit results, and resource usage for each step.
            </p>
          </div>

          <Button
            onClick={exportReport}
            variant="outline"
            size="sm"
            className="rounded-none border-white/10 hover:border-white/30 font-mono text-xs uppercase h-9 px-4 flex items-center gap-2 cursor-pointer self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5 text-accent" />
            <span>Export JSON</span>
          </Button>
        </div>

        {/* 4 SUMMARY METRIC CARDS */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 bg-card/60 border border-white/10 space-y-1">
            <span className="text-[10px] font-mono uppercase text-muted-foreground">Total Steps</span>
            <div className="text-2xl font-black font-mono text-foreground">{tasks.length}</div>
            <div className="text-[11px] text-muted-foreground">Configured workflow steps</div>
          </div>

          <div className="p-4 bg-card/60 border border-white/10 space-y-1">
            <span className="text-[10px] font-mono uppercase text-emerald-400">Completed Jobs</span>
            <div className="text-2xl font-black font-mono text-emerald-400">{completedJobs}</div>
            <div className="text-[10px] text-muted-foreground">Successful exits</div>
          </div>

          <div className="p-4 bg-card/60 border border-white/10 space-y-1">
            <span className="text-[10px] font-mono uppercase text-sky-400">Active Services</span>
            <div className="text-2xl font-black font-mono text-sky-400">{readyServices}</div>
            <div className="text-[10px] text-muted-foreground">Listening daemons</div>
          </div>

          <div className="p-4 bg-card/60 border border-white/10 space-y-1">
            <span className="text-[10px] font-mono uppercase text-red-400">Failures</span>
            <div className="text-2xl font-black font-mono text-red-400">{failedTasks}</div>
            <div className="text-[10px] text-muted-foreground">Exited with errors</div>
          </div>
        </div>

        {/* PROCESS BREAKDOWN TABLE */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-foreground">
              Step Breakdown
            </h3>
            <span className="text-[11px] text-muted-foreground">
              {tasks.length} {tasks.length === 1 ? "step" : "steps"}
            </span>
          </div>

          <div className="bg-card/40 border border-white/10 divide-y divide-white/5">
            {tasks.length === 0 ? (
              <div className="p-8 text-center text-xs font-mono text-muted-foreground">
                No tasks executed in this session.
              </div>
            ) : (
              tasks.map((t) => {
                const isService = t.type === "service";
                const Icon = isService ? Server : Briefcase;
                const stats = resources[t.id];
                return (
                  <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="p-2 bg-background border border-white/10 text-accent mt-0.5 shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold text-foreground truncate">
                            {t.name}
                          </span>
                          <Badge
                            variant="outline"
                            className="text-[8px] font-mono uppercase py-0 px-1 border-white/10 text-muted-foreground rounded-none"
                          >
                            {t.type}
                          </Badge>
                        </div>
                        <p className="text-[11px] font-mono text-muted-foreground/80 truncate">
                          <code>{t.command || "no command"}</code>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 font-mono text-[11px]">
                      {stats && (
                        <div className="flex items-center gap-3 text-muted-foreground text-[10px]">
                          <span>CPU: <strong className="text-foreground">{stats.cpu.toFixed(1)}%</strong></span>
                          <span>RAM: <strong className="text-foreground">{stats.memory.toFixed(0)} MB</strong></span>
                        </div>
                      )}

                      <span
                        className={`text-[9px] font-mono font-bold uppercase px-2 py-0.5 border ${
                          t.status === "completed" || t.status === "ready"
                            ? "bg-emerald-950/20 border-emerald-500/30 text-emerald-400"
                            : t.status === "running"
                            ? "bg-sky-950/20 border-sky-400/30 text-sky-400"
                            : t.status === "failed"
                            ? "bg-red-950/20 border-red-500/30 text-red-400"
                            : "bg-white/5 border-white/10 text-muted-foreground"
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
export default ReportPage;
