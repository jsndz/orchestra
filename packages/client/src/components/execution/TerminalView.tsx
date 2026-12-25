import { useEffect, useRef, useState } from "react";
import {
  Search,
  Download,
  Trash2,
  ExternalLink,
  Square,
  ChevronUp,
  ChevronDown,
  X,
  Terminal as TerminalIcon,
} from "lucide-react";
import Terminal, { TerminalHandle } from "./Terminal";
import { useTerminalStore } from "@/store/useTerminalStore";
import { useExecutionStore } from "@/store/useExecutionStore";
import { useTasks } from "@/hooks/useTasks";
import { TaskStatus } from "@/types";
import { toast } from "@/components/common/Toast";

function statusDotClass(state?: TaskStatus): string {
  switch (state) {
    case "ready":
    case "completed":
      return "bg-emerald-400";
    case "running":
      return "bg-sky-400 animate-pulse";
    case "starting":
      return "bg-amber-400 animate-pulse";
    case "failed":
      return "bg-red-400";
    case "stopped":
      return "bg-zinc-500";
    default:
      return "bg-zinc-600";
  }
}

interface TerminalPageProps {
  selectedTerminalId?: string | null;
  onSelectTerminal?: (id: string) => void;
}

export const TerminalPage = ({
  selectedTerminalId,
  onSelectTerminal,
}: TerminalPageProps = {}) => {
  const terminals = useTerminalStore((s) => s.terminals);
  const taskStates = useExecutionStore((s) => s.taskStates);
  const { data } = useTasks();
  const tasks = data?.tasks ?? [];

  const terminalList = Object.values(terminals);
  const [internalActiveId, setInternalActiveId] = useState<string | null>(null);
  const activeId =
    selectedTerminalId !== undefined ? selectedTerminalId : internalActiveId;
  const setActiveId = onSelectTerminal ?? setInternalActiveId;

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const termHandles = useRef<Record<string, TerminalHandle | null>>({});

  useEffect(() => {
    if ((!activeId || !terminals[activeId]) && terminalList.length > 0) {
      setActiveId(terminalList[0].id);
    }
  }, [terminalList, activeId, terminals, setActiveId]);

  // Shortcut: Cmd/Ctrl+F opens search inside the active terminal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        if (terminalList.length === 0) return;
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === "Escape" && searchOpen) {
        setSearchOpen(false);
        setSearchQuery("");
        if (activeId) termHandles.current[activeId]?.clearSearch();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [terminalList.length, searchOpen, activeId]);

  const activeTerminal = activeId ? terminals[activeId] : null;
  const currentTask = activeTerminal
    ? tasks.find(
        (t) =>
          t.name === activeTerminal.name ||
          t.id === activeTerminal.id ||
          activeTerminal.id.includes(t.id),
      )
    : null;

  const currentLiveState: TaskStatus | undefined = currentTask
    ? taskStates[currentTask.id]?.state ?? currentTask.status
    : undefined;

  const portNumber =
    currentTask?.ready?.kind === "port" ? currentTask.ready.port : null;
  const launchableUrl = portNumber
    ? `http://localhost:${portNumber}`
    : currentTask?.ready?.kind === "http"
      ? currentTask.ready.url
      : null;

  const handleOpenBrowser = () => {
    if (!launchableUrl) return;
    if (window.api?.openExternal) {
      window.api.openExternal(launchableUrl);
    } else {
      window.open(launchableUrl, "_blank");
    }
  };

  const handleClear = () => {
    if (activeId) termHandles.current[activeId]?.clear();
  };

  const handleExport = () => {
    if (!activeId || !activeTerminal) return;
    const raw = termHandles.current[activeId]?.exportText() ?? "";
    const blob = new Blob([raw], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeTerminal.name}_logs.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleStopTask = async () => {
    if (!currentTask || !window.api?.stopTask) return;
    try {
      await window.api.stopTask(currentTask.id);
      toast.success(`Stopped "${currentTask.name}"`);
    } catch (e: any) {
      toast.error(e?.message || "Failed to stop task");
    }
  };

  const canStopCurrent =
    Boolean(currentTask && window.api?.stopTask) &&
    (currentLiveState === "running" ||
      currentLiveState === "starting" ||
      currentLiveState === "ready");

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-[#09090b]">
      {/* Single Unified Terminal Toolbar & Tabs */}
      <div className="flex items-center justify-between h-9 bg-card/70 border-b border-white/10 shrink-0 select-none gap-2 pr-2">
        <div className="flex items-center h-full overflow-x-auto min-w-0">
          {terminalList.map((t) => {
            const isCurrent = activeId === t.id;
            const task = tasks.find(
              (tk) => tk.name === t.name || tk.id === t.id || t.id.includes(tk.id),
            );
            const liveState = task
              ? taskStates[task.id]?.state ?? task.status
              : undefined;

            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveId(t.id)}
                className={`px-3.5 h-full text-[11px] font-mono tracking-wider uppercase flex items-center gap-2 border-r border-white/10 transition-colors cursor-pointer shrink-0 ${
                  isCurrent
                    ? "bg-[#09090b] text-accent border-b-2 border-b-accent font-bold"
                    : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground"
                }`}
              >
                <span className={`w-1.5 h-1.5 shrink-0 ${statusDotClass(liveState)}`} />
                <span>{t.name}</span>
              </button>
            );
          })}

          {terminalList.length === 0 && (
            <div className="px-3 text-[10px] font-mono text-muted-foreground/60 uppercase tracking-wider flex items-center gap-2">
              <TerminalIcon className="w-3 h-3" />
              <span>No active streams</span>
            </div>
          )}
        </div>

        {/* Right-aligned Inline Utilities */}
        <div className="flex items-center gap-1 shrink-0">
          {launchableUrl && (
            <button
              type="button"
              onClick={handleOpenBrowser}
              className="hidden sm:flex items-center gap-1 px-2 py-0.5 mr-1 bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-500/30 text-emerald-400 font-mono text-[10px] font-bold transition-colors cursor-pointer"
              title={`Open ${launchableUrl}`}
            >
              <span className="truncate max-w-[160px]">{launchableUrl}</span>
              <ExternalLink size={10} />
            </button>
          )}

          {searchOpen ? (
            <div className="flex items-center gap-1 bg-black border border-white/20 px-1.5 py-0.5">
              <input
                autoFocus
                className="bg-transparent outline-none border-none text-[10px] font-mono w-28 placeholder:text-muted-foreground/45 text-foreground"
                placeholder="Find..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeId) termHandles.current[activeId]?.findNext(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (!activeId) return;
                  if (e.key === "Enter") {
                    if (e.shiftKey) termHandles.current[activeId]?.findPrevious(searchQuery);
                    else termHandles.current[activeId]?.findNext(searchQuery);
                  }
                }}
              />
              <button
                type="button"
                onClick={() => activeId && termHandles.current[activeId]?.findPrevious(searchQuery)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
                title="Previous match"
              >
                <ChevronUp size={11} />
              </button>
              <button
                type="button"
                onClick={() => activeId && termHandles.current[activeId]?.findNext(searchQuery)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
                title="Next match"
              >
                <ChevronDown size={11} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery("");
                  if (activeId) termHandles.current[activeId]?.clearSearch();
                }}
                className="text-muted-foreground hover:text-red-400 cursor-pointer"
                title="Close search"
              >
                <X size={11} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              disabled={terminalList.length === 0}
              className="p-1.5 text-muted-foreground/70 hover:text-accent disabled:opacity-30 transition-colors cursor-pointer"
              title="Search logs (⌘F)"
            >
              <Search size={12} />
            </button>
          )}

          <button
            type="button"
            onClick={handleExport}
            disabled={terminalList.length === 0}
            className="p-1.5 text-muted-foreground/70 hover:text-accent disabled:opacity-30 transition-colors cursor-pointer"
            title="Export buffer"
          >
            <Download size={12} />
          </button>

          <button
            type="button"
            onClick={handleClear}
            disabled={terminalList.length === 0}
            className="p-1.5 text-muted-foreground/70 hover:text-foreground disabled:opacity-30 transition-colors cursor-pointer"
            title="Clear terminal"
          >
            <Trash2 size={12} />
          </button>

          {canStopCurrent && (
            <button
              type="button"
              onClick={handleStopTask}
              className="p-1.5 text-red-400/80 hover:text-red-300 transition-colors cursor-pointer"
              title={`Stop "${currentTask?.name}"`}
            >
              <Square size={11} className="fill-current" />
            </button>
          )}
        </div>
      </div>

      {/* Full-Bleed Terminal Canvas */}
      <div className="flex-1 w-full min-h-0 relative bg-[#09090b]">
        {terminalList.map((t) => (
          <div
            key={t.id}
            className={`absolute inset-0 w-full h-full ${
              activeId === t.id
                ? "visible z-10"
                : "invisible z-0 pointer-events-none"
            }`}
          >
            <Terminal
              ref={(handle) => {
                termHandles.current[t.id] = handle;
              }}
              terminalId={t.id}
              isActive={activeId === t.id}
            />
          </div>
        ))}

        {terminalList.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center font-mono space-y-2">
            <div className="w-9 h-9 flex items-center justify-center bg-white/5 border border-white/10 text-accent">
              <TerminalIcon className="w-4 h-4" />
            </div>
            <p className="text-xs text-foreground font-bold tracking-wider uppercase">
              No Running Streams
            </p>
            <p className="text-[11px] text-muted-foreground/60 max-w-xs">
              Press Run in the top bar to start the workflow and stream live terminal output here.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default TerminalPage;
