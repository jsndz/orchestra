import { useState } from "react";
import {
  AlertTriangle,
  Network,
  TrendingUp,
  GitBranch,
  Zap,
  CheckCircle2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Task } from "@/types";
import { analyze } from "@/api/tasks";
import { useQuery } from "@tanstack/react-query";

export default function AnalysisPanel({ tasks }: { tasks: Task[] }) {
  const [selectedFailure, setSelectedFailure] = useState("");

  const { data: parallelData } = useQuery<{
    ok: boolean;
    levels: Task[][];
  }>({
    queryKey: ["parallel"],
    queryFn: () => analyze("parallel"),
  });

  const { data: cycleData } = useQuery<string[]>({
    queryKey: ["cycle"],
    queryFn: () => analyze("cycle"),
  });

  const levels: Task[][] = parallelData?.ok ? parallelData.levels : [];
  const depth = levels.length;
  const maxParallel = levels.reduce(
    (max: number, lvl: Task[]) => Math.max(max, lvl.length),
    0,
  );

  const criticalPath: Task[] = levels
    .map((lvl: Task[]) => lvl[0])
    .filter(Boolean);

  const depCounts: Record<string, number> = {};
  tasks.forEach((t) => {
    t.dependsOn.forEach((depId) => {
      const depTask = tasks.find((x) => x.id === depId);
      if (depTask) {
        depCounts[depTask.name] = (depCounts[depTask.name] ?? 0) + 1;
      }
    });
  });

  const bottlenecks = Object.entries(depCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, blocks]) => ({ name, blocks }));

  const downstream: Record<string, string[]> = {};
  tasks.forEach((t) => {
    t.dependsOn.forEach((depId) => {
      const depTask = tasks.find((x) => x.id === depId);
      if (depTask) {
        if (!downstream[depTask.name]) downstream[depTask.name] = [];
        downstream[depTask.name]!.push(t.name);
      }
    });
  });

  const getImpacted = (taskName: string): string[] => {
    const visited = new Set<string>();
    const queue = [taskName];
    while (queue.length) {
      const curr = queue.shift()!;
      for (const dep of downstream[curr] ?? []) {
        if (!visited.has(dep)) {
          visited.add(dep);
          queue.push(dep);
        }
      }
    }
    return [...visited];
  };

  const impacted = selectedFailure ? getImpacted(selectedFailure) : [];
  const hasCycle = cycleData && cycleData.length > 0;

  return (
    <div className="min-h-screen bg-background font-sans select-none overflow-y-auto">
      {/* CONTENT BODY */}
      <div className="max-w-5xl mx-auto p-6 md:p-8 space-y-6">
        <div className="border-b border-white/10 pb-4">
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Workflow Analysis
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Run order, parallel stages, dependency loops, and failure impact.
          </p>
        </div>

        {/* CYCLE DETECTION STATUS BANNER */}
        {hasCycle ? (
          <div className="p-4 border border-red-500/40 bg-red-950/20 text-red-400 text-xs flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <div>
              <strong className="font-semibold">Circular dependency found:</strong> Remove the loop before running. Affected steps:{" "}
              <span className="font-mono">{cycleData.join(", ")}</span>
            </div>
          </div>
        ) : (
          <div className="p-3.5 border border-emerald-500/30 bg-emerald-950/10 text-emerald-400 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Dependencies look good — no circular links found.</span>
            </div>
            <Badge variant="outline" className="text-[10px] font-medium border-emerald-500/30 text-emerald-400 rounded-none py-0.5">
              Valid
            </Badge>
          </div>
        )}

        {/* 4 METRIC CARDS */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-5 bg-card/60 border border-white/10 space-y-1">
            <span className="text-[10px] font-mono uppercase text-muted-foreground">Total Steps</span>
            <div className="text-2xl font-black font-mono text-foreground">{tasks.length}</div>
            <div className="text-[10px] text-muted-foreground">Registered tasks</div>
          </div>

          <div className="p-5 bg-card/60 border border-white/10 space-y-1">
            <span className="text-[10px] font-mono uppercase text-muted-foreground">Pipeline Depth</span>
            <div className="text-2xl font-black font-mono text-accent">{depth}</div>
            <div className="text-[10px] text-muted-foreground">Sequential stages</div>
          </div>

          <div className="p-5 bg-card/60 border border-white/10 space-y-1">
            <span className="text-[10px] font-mono uppercase text-muted-foreground">Max Parallelism</span>
            <div className="text-2xl font-black font-mono text-foreground">{maxParallel}</div>
            <div className="text-[10px] text-muted-foreground">Concurrent branches</div>
          </div>

          <div className="p-5 bg-card/60 border border-white/10 space-y-1">
            <span className="text-[10px] font-mono uppercase text-muted-foreground">Critical Path</span>
            <div className="text-2xl font-black font-mono text-accent">{criticalPath.length}</div>
            <div className="text-[10px] text-muted-foreground">Longest blocking chain</div>
          </div>
        </div>

        {/* CRITICAL PATH SEQUENCE */}
        <div className="p-6 bg-card/40 border border-white/10 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-accent" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">
              Critical Path Sequence
            </h3>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            The longest blocking path determining the baseline minimum execution duration of your workflow:
          </p>

          <div className="flex flex-wrap items-center gap-2 p-3 bg-black/40 border border-white/5 font-mono text-xs">
            {criticalPath.length === 0 ? (
              <span className="text-muted-foreground/60 text-xs">No execution path detected.</span>
            ) : (
              criticalPath.map((task, i) => (
                <div key={task.id + i} className="flex items-center gap-2">
                  <span className="px-2 py-1 bg-white/5 border border-white/10 text-foreground font-bold">
                    {task.name}
                  </span>
                  {i < criticalPath.length - 1 && (
                    <GitBranch className="w-3.5 h-3.5 text-accent/60 shrink-0" />
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* TOP BOTTLENECKS */}
        <div className="p-6 bg-card/40 border border-white/10 space-y-4">
          <div className="flex items-center gap-2">
            <Network className="w-4 h-4 text-accent" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">
              High-Fanout Bottleneck Steps
            </h3>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Tasks that block the most downstream steps. Optimizing or caching these commands yields the highest pipeline speedup:
          </p>

          <div className="space-y-2">
            {bottlenecks.length === 0 ? (
              <div className="p-4 bg-black/40 border border-white/5 text-xs text-muted-foreground font-mono">
                No blocking dependencies found.
              </div>
            ) : (
              bottlenecks.map((b) => (
                <div
                  key={b.name}
                  className="flex items-center justify-between p-3 bg-black/40 border border-white/10 hover:border-white/25 transition-colors font-mono"
                >
                  <span className="text-xs font-bold text-foreground">{b.name}</span>
                  <Badge variant="outline" className="text-[10px] font-mono border-amber-500/30 text-amber-400 bg-amber-950/20 rounded-none">
                    Blocks {b.blocks} downstream step{b.blocks > 1 ? "s" : ""}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </div>

        {/* BLAST RADIUS FAILURE SIMULATOR */}
        <div className="p-6 bg-card/40 border border-white/10 space-y-4">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-accent" />
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">
              Failure Blast Radius Simulator
            </h3>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Select a task to simulate an unexpected process failure and inspect which downstream services and jobs would be halted:
          </p>

          <div className="flex items-center gap-3">
            <Select value={selectedFailure} onValueChange={setSelectedFailure}>
              <SelectTrigger className="w-full sm:w-80 bg-black/60 border border-white/15 rounded-none font-mono text-xs h-9">
                <SelectValue placeholder="Select a task to simulate failure..." />
              </SelectTrigger>
              <SelectContent className="bg-card border border-white/15 rounded-none font-mono text-xs">
                {tasks.map((t) => (
                  <SelectItem key={t.id} value={t.name}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedFailure && (
            <div className="p-4 bg-black/60 border border-white/10 space-y-2 font-mono text-xs">
              <span className="text-[10px] uppercase text-muted-foreground">
                Impacted Downstream Steps ({impacted.length}):
              </span>
              {impacted.length === 0 ? (
                <div className="text-emerald-400 text-xs">
                  ✓ Isolated node. No other tasks depend on this step.
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 pt-1">
                  {impacted.map((taskName) => (
                    <span
                      key={taskName}
                      className="px-2 py-1 bg-red-950/30 border border-red-500/40 text-red-400 font-bold"
                    >
                      {taskName}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
