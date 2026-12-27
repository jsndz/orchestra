import { ReactNode, useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Home,
  GitBranch,
  Play,
  Square,
  RefreshCw,
  Bot,
  Plug,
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
import { toast } from "@/components/common/Toast";

interface AppShellProps {
  children: ReactNode;
}

export default function AppShell({ children }: AppShellProps) {
  useExecutionEvents();

  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [workspaces, setWorkspaces] = useState<
    Array<{ id?: string; path: string; name: string; active: boolean; taskCount: number; running?: boolean; globalState?: string }>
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

  useEffect(() => {
    const api = window.api;
    if (!api?.onWorkflowEvent) return;
    const offDraft = api.onWorkflowEvent("draft:updated", () => {
      refreshWorkspaces();
    });
    const offSubmitted = api.onWorkflowEvent("workflow:submitted", () => {
      refreshWorkspaces();
    });
    return () => {
      offDraft();
      offSubmitted();
    };
  }, []);

  const handleSelectWorkspace = async (workspacePath: string) => {
    if (!window.api?.selectWorkspace) return;
    const res = await window.api.selectWorkspace(workspacePath);
    if (res?.ok) {
      setWorkflowName(res.name);
      const selected = workspaces.find(
        (w) => (w.id || w.path) === workspacePath,
      );
      if (selected?.running) {
        setGlobalState("running");
      }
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

  const handleRun = async () => {
    useLogStore.getState().clearLogs();
    useTerminalStore.getState().removeAllTerminals();
    resetExecutionState();
    try {
      await execute();
      if (location.pathname !== "/execution") {
        navigate("/execution");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg);
      if (msg.toLowerCase().includes("currently running")) {
        setGlobalState("running");
      }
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

  const statusIndicator = (() => {
    switch (globalState) {
      case "running":
        return {
          dot: "bg-sky-400 animate-pulse",
          text: "text-sky-400",
          label: "running",
        };
      case "failed":
        return {
          dot: "bg-red-400",
          text: "text-red-400",
          label: "failed",
        };
      case "completed":
        return {
          dot: "bg-emerald-400",
          text: "text-emerald-400",
          label: "completed",
        };
      case "stopped":
        return {
          dot: "bg-zinc-400",
          text: "text-zinc-400",
          label: "stopped",
        };
      default:
        return {
          dot: "bg-zinc-500/80",
          text: "text-muted-foreground/80",
          label: "idle",
        };
    }
  })();

  const navItems = [
    { to: "/", icon: Home, label: "Home", exact: true },
    { to: "/tasks", icon: GitBranch, label: "Workflows" },
    { to: "/agent", icon: Bot, label: "AI Agent" },
    { to: "/mcp", icon: Plug, label: "MCP" },
    { to: "/templates", icon: Sparkles, label: "Templates" },
    { to: "/settings", icon: Settings, label: "Settings" },
  ];

  const isWorkflowRoute =
    location.pathname.startsWith("/tasks") ||
    location.pathname.startsWith("/execution");

  const sectionLabel = (() => {
    if (location.pathname === "/") return "Home";
    if (location.pathname.startsWith("/tasks")) return "Workflows";
    if (location.pathname.startsWith("/execution")) return "Run";
    if (location.pathname.startsWith("/agent")) return "AI Agent";
    if (location.pathname.startsWith("/mcp")) return "MCP";
    if (location.pathname.startsWith("/templates")) return "Templates";
    if (
      location.pathname.startsWith("/inspect") ||
      location.pathname.startsWith("/analysis")
    ) {
      return "Analysis";
    }
    if (location.pathname.startsWith("/settings")) return "Settings";
    return "Workspace";
  })();

  return (
    <div className="flex flex-col h-screen w-screen bg-background font-sans select-none overflow-hidden">
      <header className="h-12 w-full bg-background/95 backdrop-blur-md border-b border-white/10 px-4 flex items-center justify-between gap-4 shrink-0 z-40">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            className="flex items-center gap-2.5 cursor-pointer group shrink-0 focus-visible:outline-1 focus-visible:outline-accent"
            onClick={() => navigate("/")}
            aria-label="Orchestra Home"
          >
            <img
              src="./icon.png"
              alt=""
              className="w-[18px] h-[18px] grayscale brightness-200 transition-transform duration-150 group-hover:scale-105"
            />
            <span className="font-sans text-[13px] font-semibold tracking-[0.14em] leading-none text-foreground">
              ORCHESTRA
            </span>
          </button>

          <div className="h-4 w-px bg-white/10 shrink-0" />

          <div
            ref={wsMenuRef}
            className="flex items-center gap-2 min-w-0 relative"
          >
            <button
              type="button"
              onClick={() => {
                refreshWorkspaces();
                setWsMenuOpen((o) => !o);
              }}
              aria-expanded={wsMenuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-1.5 px-2 h-7 text-[12px] font-sans font-medium text-muted-foreground hover:text-foreground hover:bg-white/[0.05] cursor-pointer shrink-0 transition-colors focus-visible:outline-1 focus-visible:outline-accent"
              title="Switch workspace"
            >
              <span className="max-w-[130px] truncate leading-none">
                {workspaces.find((w) => w.active)?.name || "No workspace"}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-muted-foreground/70 shrink-0" />
            </button>

            {wsMenuOpen && (
              <div className="absolute top-8 left-0 z-50 w-64 bg-card border border-white/15 shadow-2xl py-1 text-[12px] font-sans">
                {workspaces.map((ws) => (
                  <button
                    key={ws.id || ws.path}
                    type="button"
                    onClick={() => handleSelectWorkspace(ws.id || ws.path)}
                    className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-white/5 cursor-pointer transition-colors ${
                      ws.active ? "text-accent bg-accent/10" : "text-foreground"
                    }`}
                  >
                    <span className="truncate font-medium">{ws.name}</span>
                    <span className="text-[11px] font-mono text-muted-foreground shrink-0 ml-2 tabular-nums">
                      {ws.taskCount} {ws.taskCount === 1 ? "task" : "tasks"}
                    </span>
                  </button>
                ))}
                <div className="border-t border-white/10 mt-1 pt-1">
                  <button
                    type="button"
                    onClick={handleOpenFolderWorkspace}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-accent hover:bg-white/5 cursor-pointer transition-colors"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>Open folder...</span>
                  </button>
                </div>
              </div>
            )}

            {isWorkflowRoute && (
              <>
                <span className="text-white/20 text-[12px] hidden sm:inline">/</span>
                <span className="font-sans text-[12px] font-normal text-muted-foreground/80 hidden sm:inline shrink-0 leading-none">
                  {sectionLabel}
                </span>
                <span className="text-white/20 text-[12px] hidden sm:inline">/</span>

                {editingName ? (
                  <Input
                    autoFocus
                    className="bg-card border border-accent/60 rounded-none px-2 h-7 w-44 text-[12px] font-mono font-medium text-foreground tracking-tight outline-none"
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
                    className="font-mono text-[12px] font-medium tracking-tight text-foreground hover:text-accent hover:bg-white/[0.04] px-1.5 h-7 inline-flex items-center cursor-pointer transition-colors truncate max-w-[200px] leading-none focus-visible:outline-1 focus-visible:outline-accent"
                    title="Click to rename workflow"
                  >
                    {workflowName || "untitled-workflow"}
                  </button>
                )}
              </>
            )}
          </div>

          <div
            className={`hidden md:flex items-center gap-1.5 pl-1 font-mono text-[11px] font-medium tracking-tight shrink-0 leading-none ${statusIndicator.text}`}
          >
            <span className={`w-1.5 h-1.5 shrink-0 ${statusIndicator.dot}`} />
            <span>{statusIndicator.label}</span>
            {isRunning && (
              <span className="opacity-75 tabular-nums ml-0.5">
                {formatTime(elapsedSeconds)}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="hidden lg:inline-flex items-center gap-2 px-2.5 h-7 text-muted-foreground hover:text-foreground text-[12px] font-sans font-medium border border-white/10 bg-transparent hover:bg-white/[0.05] hover:border-white/20 transition-colors cursor-pointer leading-none focus-visible:outline-1 focus-visible:outline-accent"
            title="Command Palette (⌘K)"
          >
            <Command className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Commands</span>
            <kbd className="font-mono text-[10px] text-muted-foreground/70 bg-white/[0.06] px-1 py-0.5 leading-none">
              ⌘K
            </kbd>
          </button>

          {location.pathname !== "/" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setTemplatesOpen(true)}
              className="hidden sm:inline-flex h-7 rounded-none font-sans text-[12px] font-medium border-white/10 bg-transparent hover:bg-white/[0.05] hover:border-white/20 text-muted-foreground hover:text-foreground items-center gap-1.5 cursor-pointer px-2.5 leading-none"
              title="Workflow Templates"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Templates</span>
            </Button>
          )}

          <div className="h-4 w-px bg-white/10 hidden sm:block" />

          {isRunning ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRestart}
                disabled={stopping}
                className="h-7 rounded-none font-sans text-[12px] font-medium border-white/10 bg-transparent hover:bg-white/[0.05] hover:border-white/25 text-foreground px-2.5 inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.96] transition-[transform,color,border-color,background-color] leading-none"
                title="Restart Workflow"
              >
                <RefreshCw className="w-3 h-3" />
                <span className="hidden sm:inline">Restart</span>
              </Button>
              <Button
                size="sm"
                onClick={handleStop}
                disabled={stopping}
                className="h-7 rounded-none font-sans text-[12px] font-medium border border-red-500/40 bg-red-950/25 text-red-400 hover:bg-red-500 hover:text-white px-3 inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.96] transition-[transform,color,border-color,background-color] leading-none"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>Stop</span>
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              onClick={handleRun}
              className="h-7 rounded-none bg-accent text-background hover:bg-accent/90 font-sans text-[12px] font-semibold px-3.5 inline-flex items-center gap-1.5 cursor-pointer active:scale-[0.96] transition-[transform,background-color] leading-none"
            >
              <Play className="w-2.5 h-2.5 fill-current translate-x-[0.5px]" />
              <span>Run</span>
            </Button>
          )}
        </div>
      </header>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <nav className="w-12 bg-card/70 border-r border-white/10 flex flex-col items-center py-2.5 gap-1.5 shrink-0 z-30">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to) ||
                (item.to === "/tasks" &&
                  location.pathname.startsWith("/execution"));

            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={item.label}
                aria-label={item.label}
                className={`w-9 h-9 flex items-center justify-center border transition-[transform,color,border-color,background-color] active:scale-[0.96] focus-visible:outline-1 focus-visible:outline-accent relative ${
                  active
                    ? "bg-accent/10 border-accent/40 text-accent"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-white/5"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.to === "/tasks" && isRunning && (
                  <span className="absolute top-1 right-1 w-1.5 h-1.5 bg-sky-400 animate-pulse" />
                )}
              </NavLink>
            );
          })}
        </nav>

        <main className="flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col">
          {children}
        </main>
      </div>

      <StatusBar />
    </div>
  );
}
