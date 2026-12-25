import { AlertTriangle, RotateCcw, Square, Terminal } from "lucide-react";
import { useOutputStore } from "./useOutputStore";
import { useOutputStream } from "./useOutputStream";

const STATUS_DOT: Record<string, string> = {
  idle: "bg-zinc-500",
  starting: "bg-amber-400 animate-pulse",
  running: "bg-sky-400 animate-pulse",
  ready: "bg-emerald-400",
  completed: "bg-emerald-400",
  failed: "bg-rose-500",
  stopped: "bg-zinc-400",
};

const STREAM_COLOR: Record<string, string> = {
  stdout: "text-zinc-200",
  stderr: "text-rose-400",
  system: "text-amber-300",
};

/**
 * Standalone Output UI view scoped by `workflowId`.
 * Displays concurrent workflow tabs, per-task output streams, and a re-run
 * prompt whenever a workflow finishes with failures.
 */
export function OutputView() {
  useOutputStream();

  const workflows = useOutputStore((s) => s.workflows);
  const activeWorkflowId = useOutputStore((s) => s.activeWorkflowId);
  const setActiveWorkflow = useOutputStore((s) => s.setActiveWorkflow);
  const selectTask = useOutputStore((s) => s.selectTask);

  const workflowList = Object.values(workflows);
  const active =
    (activeWorkflowId ? workflows[activeWorkflowId] : undefined) ??
    workflowList[0];

  const taskIds = active
    ? Array.from(
        new Set([
          ...Object.keys(active.tasks),
          ...Object.keys(active.logs),
        ]),
      )
    : [];

  const activeTaskId = active?.selectedTaskId ?? taskIds[0] ?? null;
  const chunks =
    active && activeTaskId ? active.logs[activeTaskId] ?? [] : [];

  const handleRerun = () => {
    if (!active) return;
    void window.api?.startWorkflow?.(active.workflowId);
  };

  const handleStop = () => {
    if (!active) return;
    void window.api?.stopWorkflow?.(active.workflowId);
  };

  if (!active) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-muted-foreground font-mono text-xs gap-2">
        <Terminal className="w-6 h-6 opacity-50" />
        <span>No workflow output yet. Submit or start a workflow to stream logs.</span>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-background text-foreground font-mono text-xs">
      {/* Workflow Tabs */}
      <div className="flex items-center justify-between border-b border-white/10 px-3 bg-card/40">
        <div className="flex items-center gap-1 overflow-x-auto py-1.5">
          {workflowList.map((wf) => (
            <button
              key={wf.workflowId}
              type="button"
              onClick={() => setActiveWorkflow(wf.workflowId)}
              className={`flex items-center gap-2 px-3 py-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                wf.workflowId === active.workflowId
                  ? "border-accent/60 bg-accent/10 text-accent"
                  : "border-white/10 text-muted-foreground hover:text-foreground hover:bg-white/5"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[wf.status] ?? "bg-zinc-500"}`}
              />
              <span>{wf.name}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 py-1.5">
          {active.status === "running" ? (
            <button
              type="button"
              onClick={handleStop}
              className="flex items-center gap-1.5 px-2.5 py-1 border border-rose-500/40 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
            >
              <Square className="w-3 h-3" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRerun}
              className="flex items-center gap-1.5 px-2.5 py-1 border border-accent/40 text-accent hover:bg-accent/10 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Re-run</span>
            </button>
          )}
        </div>
      </div>

      {/* Failure Banner */}
      {(active.planError || active.failedTaskIds.length > 0) && (
        <div className="flex items-center justify-between gap-3 px-4 py-2 border-b border-rose-500/30 bg-rose-500/10 text-rose-300">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {active.planError
                ? `Plan failed: ${active.planError}`
                : `Failed tasks: ${active.failedTaskIds.join(", ")}`}
            </span>
          </div>
          <button
            type="button"
            onClick={handleRerun}
            className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 border border-rose-400/50 hover:bg-rose-500/20 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Re-run workflow</span>
          </button>
        </div>
      )}

      {/* Task Filter Chips */}
      <div className="flex items-center gap-1.5 px-3 py-2 border-b border-white/10 overflow-x-auto">
        {taskIds.map((taskId) => {
          const task = active.tasks[taskId];
          const status = task?.status ?? "idle";
          return (
            <button
              key={taskId}
              type="button"
              onClick={() => selectTask(active.workflowId, taskId)}
              className={`flex items-center gap-2 px-2.5 py-1 border cursor-pointer whitespace-nowrap ${
                taskId === activeTaskId
                  ? "border-white/30 bg-white/10 text-foreground"
                  : "border-white/10 text-muted-foreground hover:bg-white/5"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[status] ?? "bg-zinc-500"}`}
              />
              <span>{task?.taskName ?? taskId}</span>
              {task && (
                <span className="text-[10px] opacity-60">
                  {task.attempt}/{task.maxAttempts}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Output Stream */}
      <div className="flex-1 overflow-auto p-4 bg-black/40 space-y-0.5 select-text">
        {chunks.length === 0 ? (
          <div className="text-muted-foreground opacity-60">
            Waiting for output...
          </div>
        ) : (
          chunks.map((chunk, i) => (
            <pre
              key={`${chunk.ts}-${i}`}
              className={`whitespace-pre-wrap break-words leading-relaxed ${
                STREAM_COLOR[chunk.stream] ?? "text-zinc-200"
              }`}
            >
              {chunk.data}
            </pre>
          ))
        )}
      </div>
    </div>
  );
}
