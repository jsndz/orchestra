import { ReactNode, useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Home,
  GitBranch,
  Play,
  Square,
  RefreshCw,
  BarChart3,
  Bot,
  Command,
  Sparkles,
  FolderPlus,
  ChevronDown,
  Settings,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import StatusBar from "@/components/layout/StatusBar";
import { useExecutionEvents } from "@/hooks/useExecutionEvents";
import { useExecutionStore } from "@/store/useExecutionStore";
import { useWorkflowStore } from "@/store/useAppStore";
import { useModalStore } from "@/store/useModalStore";
import { useLogStore } from "@/store/useLogStore";
import { useTerminalStore } from "@/store/useTerminalStore";
import { execute, stopExecution } from "@/api/tasks";

interface AppShellProps {
  children: ReactNode;
}

export default function AppShell({ children }: AppShellProps) {
  useExecutionEvents();

  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [workspaces, setWorkspaces] = useState<
    Array<{ path: string; name: string; active: boolean; taskCount: number; globalState: string }>
  >([]);
  const [wsMenuOpen, setWsMenuOpen] = useState(false);
  const wsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!wsMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (wsMenuRef.current && !wsMenuRef.current.contains(e.target as Node)) {
        setWsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setWsMenuOpen(false);
    };
    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [wsMenuOpen]);

  const refreshWorkspaces = async () => {
    if (!window.api?.listWorkspaces) return;
    try {
      const list = await window.api.listWorkspaces();
      if (Array.isArray(list)) setWorkspaces(list);
    } catch {}
  };

  useEffect(() => {
    refreshWorkspaces();
  }, [location.pathname]);

  const handleSelectWorkspace = async (workspacePath: string) => {
    if (!window.api?.selectWorkspace) return;
    const res = await window.api.selectWorkspace(workspacePath);
    if (res?.ok) {
      setWorkflowName(res.name);
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      refreshWorkspaces();
    }
    setWsMenuOpen(false);
  };

  const handleOpenFolderWorkspace = async () => {
    if (!window.api?.selectFolder || !window.api?.selectWorkspace) return;
    const dir = await window.api.selectFolder();
    if (!dir) return;
    await handleSelectWorkspace(dir);
  };

  const workflowName = useWorkflowStore((s) => s.workflowName);
  const setWorkflowName = useWorkflowStore((s) => s.setWorkflowName);

  const globalState = useExecutionStore((s) => s.globalState);
  const startedAt = useExecutionStore((s) => s.startedAt);
  const setGlobalState = useExecutionStore((s) => s.setGlobalState);
  const resetExecutionState = useExecutionStore((s) => s.resetExecutionState);

  const setCommandPaletteOpen = useModalStore((s) => s.setCommandPaletteOpen);
  const setTemplatesOpen = useModalStore((s) => s.setTemplatesOpen);
  const setMcpOpen = useModalStore((s) => s.setMcpOpen);

  const [editingName, setEditingName] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (globalState !== "running" || !startedAt) {
      if (globalState === "idle") setElapsedSeconds(0);
      return;
    }
    const tick = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [globalState, startedAt]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const isRunning = globalState === "running";

  const handleRun = () => {
    useLogStore.getState().clearLogs();
    useTerminalStore.getState().removeAllTerminals();
    resetExecutionState();
    execute();
    if (location.pathname !== "/execution") {
      navigate("/execution");
    }
  };

  const handleStop = async () => {
    if (stopping) return;
    setStopping(true);
    try {
      await stopExecution();
      setGlobalState("stopped");
    } finally {
      setStopping(false);
    }
  };

  const handleRestart = async () => {
    setStopping(true);
    try {
      await stopExecution();
    } catch {} finally {
      setStopping(false);
    }
    useLogStore.getState().clearLogs();
    useTerminalStore.getState().removeAllTerminals();
    resetExecutionState();
    execute();
    if (location.pathname !== "/execution") {
      navigate("/execution");
    }
  };

  const statusBadgeClass = (() => {
    switch (globalState) {
      case "running":
        return "border-sky-400/40 bg-sky-950/20 text-sky-400";
      case "failed":
        return "border-red-500/40 bg-red-950/20 text-red-400";
      case "completed":
        return "border-emerald-500/40 bg-emerald-950/20 text-emerald-400";
      default:
        return "border-white/10 bg-white/5 text-muted-foreground";
    }
  })();

  const navItems = [
    { to: "/", icon: Home, label: "Workflows", exact: true },
    { to: "/tasks", icon: GitBranch, label: "Tasks" },
    { to: "/execution", icon: Play, label: "Run" },
    { to: "/inspect", icon: BarChart3, label: "Analysis" },
  ];

  const sectionLabel = (() => {
    if (location.pathname === "/") return "WORKFLOWS";
    if (location.pathname.startsWith("/tasks")) return "TASKS";
    if (location.pathname.startsWith("/execution")) return "RUN";
    if (
      location.pathname.startsWith("/inspect") ||
      location.pathname.startsWith("/analysis")
    ) {
      return "ANALYSIS";
    }
    if (location.pathname.startsWith("/settings")) return "SETTINGS";
    return "WORKSPACE";
  })();

  return (
    <div className="flex flex-col h-screen w-screen bg-background font-sans select-none overflow-hidden">
      <header className="h-12 w-full bg-background/95 backdrop-blur-md border-b border-white/10 px-4 flex items-center justify-between shrink-0 z-40">
        <div className="flex items-center gap-4 min-w-0">
          <div
            className="flex items-center gap-2 cursor-pointer group shrink-0"
            onClick={() => navigate("/")}
          >
            <img
              src="./icon.png"
              alt="Orchestra"
              className="w-5 h-5 grayscale brightness-200 group-hover:scale-105 transition-transform"
            />
            <span className="text-xs font-black font-mono tracking-widest uppercase text-foreground">
              ORCHESTRA
            </span>
          </div>

          <div className="h-4 w-[1px] bg-white/10 shrink-0" />

          <div ref={wsMenuRef} className="flex items-center font-mono text-[11px] uppercase tracking-wider min-w-0 relative">
            <button
              type="button"
              onClick={() => {
                refreshWorkspaces();
                setWsMenuOpen((o) => !o);
              }}
              aria-expanded={wsMenuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-1 px-2 h-7 border border-white/10 bg-white/[0.02] hover:bg-white/[0.06] text-foreground mr-2 cursor-pointer shrink-0 transition-colors focus-visible:outline-1 focus-visible:outline-accent"
              title="Switch Workspace"
            >
              <span className="max-w-[120px] truncate text-[10px]">
                {workspaces.find((w) => w.active)?.name || "No Workspace"}
              </span>
              <ChevronDown className="w-3 h-3 text-muted-foreground" />
            </button>

            {wsMenuOpen && (
              <div className="absolute top-8 left-0 z-50 w-64 bg-card border border-white/15 shadow-2xl py-1 font-mono text-[11px]">
                {workspaces.map((ws) => (
                  <button
                    key={ws.path}
                    type="button"
                    onClick={() => handleSelectWorkspace(ws.path)}
                    className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-white/5 cursor-pointer ${
                      ws.active ? "text-accent bg-accent/10" : "text-foreground"
                    }`}
                  >
                    <span className="truncate">{ws.name}</span>
                    <span className="text-[9px] text-muted-foreground shrink-0 ml-2">
                      {ws.taskCount} {ws.taskCount === 1 ? "task" : "tasks"}
                    </span>
                  </button>
                ))}
                <div className="border-t border-white/10 mt-1 pt-1">
                  <button
                    type="button"
                    onClick={handleOpenFolderWorkspace}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-accent hover:bg-white/5 cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>Open Folder...</span>
                  </button>
                </div>
              </div>
            )}

            <span className="text-muted-foreground/60 hidden sm:inline">{sectionLabel}</span>
            <span className="mx-2 text-muted-foreground/30 hidden sm:inline">/</span>
            {editingName ? (
              <Input
                autoFocus
                className="bg-card border border-accent/60 rounded-none px-2 h-7 w-44 text-[11px] font-mono text-accent uppercase outline-none"
                value={workflowName}
                onChange={(e) => setWorkflowName(e.target.value)}
                onBlur={() => setEditingName(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === "Escape") setEditingName(false);
                }}
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingName(true)}
                className="text-accent font-bold cursor-pointer hover:bg-accent hover:text-background px-1.5 py-0.5 transition-colors truncate max-w-[200px]"
                title="Click to rename workflow"
              >
                {workflowName || "UNTITLED_WORKFLOW"}
              </button>
            )}
          </div>

          <div
            className={`hidden md:flex items-center gap-1.5 px-2 py-0.5 border font-mono text-[10px] tracking-wider uppercase font-bold shrink-0 ${statusBadgeClass}`}
          >
            <span
              className={`w-1.5 h-1.5 bg-current ${isRunning ? "animate-pulse" : ""}`}
            />
            <span>{globalState}</span>
            {isRunning && <span className="opacity-75 tabular-nums">• {formatTime(elapsedSeconds)}</span>}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="hidden lg:flex items-center gap-2 px-2.5 h-7 text-muted-foreground hover:text-foreground text-[10px] font-mono border border-white/10 bg-white/[0.02] hover:bg-white/5 transition-colors cursor-pointer"
            title="Command Palette (⌘K)"
          >
            <Command className="w-3 h-3 text-accent" />
            <span>Commands</span>
            <kbd className="px-1 text-[8px] bg-white/10 text-muted-foreground">⌘K</kbd>
          </button>

          {location.pathname !== "/" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setTemplatesOpen(true)}
              className="hidden sm:flex h-7 rounded-none font-sans text-[11px] font-medium border-white/10 hover:border-accent/40 text-foreground items-center gap-1.5 cursor-pointer px-2.5"
              title="Starter Templates"
            >
              <Sparkles className="w-3 h-3 text-accent" />
              <span>Templates</span>
            </Button>
          )}

          <div className="h-4 w-[1px] bg-white/10 mx-0.5" />

          {isRunning ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRestart}
                disabled={stopping}
                className="h-7 rounded-none font-mono text-[10px] uppercase border-white/10 hover:border-white/30 px-2.5 flex items-center gap-1 cursor-pointer active:scale-[0.96] transition-[transform,color,border-color,background-color]"
                title="Restart Workflow"
              >
                <RefreshCw className="w-3 h-3" />
                <span className="hidden sm:inline">Restart</span>
              </Button>
              <Button
                size="sm"
                onClick={handleStop}
                disabled={stopping}
                className="h-7 rounded-none font-mono text-[10px] font-bold uppercase border border-red-500/40 bg-red-950/25 text-red-400 hover:bg-red-500 hover:text-white px-3 flex items-center gap-1 cursor-pointer active:scale-[0.96] transition-[transform,color,border-color,background-color]"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>Stop</span>
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              onClick={handleRun}
              className="h-7 rounded-none bg-accent text-background hover:bg-accent/90 font-mono text-[10px] font-bold uppercase tracking-wider px-3 flex items-center gap-1 cursor-pointer active:scale-[0.96] transition-[transform,background-color]"
            >
              <Play className="w-2.5 h-2.5 fill-current" />
              <span>Run</span>
            </Button>
          )}
        </div>
      </header>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <nav className="w-12 bg-card/70 border-r border-white/10 flex flex-col items-center py-2 gap-1 shrink-0 z-30">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to) ||
                (item.to === "/inspect" &&
                  location.pathname.startsWith("/analysis"));

            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={item.label}
                aria-label={item.label}
                className={`w-9 h-9 flex items-center justify-center border transition-[transform,color,border-color,background-color] active:scale-[0.96] focus-visible:outline-1 focus-visible:outline-accent relative ${
                  active
                    ? "bg-accent/15 border-accent/40 text-accent"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-white/5"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.to === "/execution" && isRunning && (
                  <span className="absolute top-1 right-1 w-1.5 h-1.5 bg-sky-400 animate-pulse" />
                )}
              </NavLink>
            );
          })}

          <div className="flex-1" />

          <NavLink
            to="/settings"
            title="Settings"
            aria-label="Settings"
            className={`w-9 h-9 flex items-center justify-center border transition-[transform,color,border-color,background-color] active:scale-[0.96] focus-visible:outline-1 focus-visible:outline-accent ${
              location.pathname.startsWith("/settings")
                ? "bg-accent/15 border-accent/40 text-accent"
                : "border-transparent text-muted-foreground hover:text-foreground hover:bg-white/5"
            }`}
          >
            <Settings className="w-4 h-4" />
          </NavLink>

          <button
            type="button"
            onClick={() => setMcpOpen(true)}
            title="MCP / AI Agents"
            aria-label="Open MCP AI Agents setup"
            className="w-9 h-9 flex items-center justify-center border border-transparent text-muted-foreground hover:text-accent hover:bg-white/5 transition-[transform,color,background-color] active:scale-[0.96] focus-visible:outline-1 focus-visible:outline-accent cursor-pointer"
          >
            <Bot className="w-4 h-4" />
          </button>
        </nav>

        <main className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col">
          {children}
        </main>
      </div>

      <StatusBar />
    </div>
  );
}
