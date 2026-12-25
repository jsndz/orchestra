import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Play,
  PlusCircle,
  Sparkles,
  Bot,
  Activity,
  FileText,
  Home,
  Server,
  Briefcase,
  Layers,
  ArrowRight,
  X,
} from "lucide-react";
import { useTasks } from "@/hooks/useTasks";
import { useWorkflowStore } from "@/store/useAppStore";
import { stopExecution } from "@/api/tasks";
import { toast } from "@/components/common/Toast";

type CommandItem = {
  id: string;
  title: string;
  subtitle?: string;
  category: "Navigation" | "Actions" | "Tasks" | "Templates";
  icon: typeof Search;
  shortcut?: string;
  action: () => void;
};

export default function CommandPalette({
  isOpen,
  onClose,
  onOpenTemplates,
  onOpenMcp,
}: {
  isOpen: boolean;
  onClose: () => void;
  onOpenTemplates?: () => void;
  onOpenMcp?: () => void;
}) {
  const navigate = useNavigate();
  const { data } = useTasks();
  const tasks = data?.tasks ?? [];
  const workflowName = useWorkflowStore((s) => s.workflowName);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const commandItems: CommandItem[] = [
    // Navigation
    {
      id: "nav-home",
      title: "Go to Home / Command Hub",
      subtitle: "Recent workflows and launchpad",
      category: "Navigation",
      icon: Home,
      shortcut: "⌘H",
      action: () => {
        navigate("/");
        onClose();
      },
    },
    {
      id: "nav-tasks",
      title: "Go to Workflow Editor",
      subtitle: `Edit flow: ${workflowName || "Untitled"}`,
      category: "Navigation",
      icon: Layers,
      shortcut: "⌘E",
      action: () => {
        navigate("/tasks");
        onClose();
      },
    },
    {
      id: "nav-exec",
      title: "Go to Run View",
      subtitle: "Live terminals & flow monitoring",
      category: "Navigation",
      icon: Play,
      shortcut: "⌘R",
      action: () => {
        navigate("/execution");
        onClose();
      },
    },
    {
      id: "nav-analysis",
      title: "Open Flow Analysis",
      subtitle: "Run order, loops, and bottlenecks",
      category: "Navigation",
      icon: Activity,
      action: () => {
        navigate("/analysis");
        onClose();
      },
    },
    {
      id: "nav-report",
      title: "Open Run Execution Report",
      subtitle: "Post-run task metrics and health report",
      category: "Navigation",
      icon: FileText,
      action: () => {
        navigate("/report");
        onClose();
      },
    },

    // Actions
    {
      id: "act-add-step",
      title: "Add Step to Workflow",
      subtitle: "Open step creation drawer with presets",
      category: "Actions",
      icon: PlusCircle,
      shortcut: "⌘N",
      action: () => {
        navigate("/tasks");
        onClose();
      },
    },
    {
      id: "act-new",
      title: "Create New Workflow",
      subtitle: "Start a fresh blank workflow",
      category: "Actions",
      icon: PlusCircle,
      shortcut: "⇧⌘N",
      action: () => {
        navigate("/tasks");
        onClose();
      },
    },
    {
      id: "act-templates",
      title: "Explore Starter Templates",
      subtitle: "Next.js, Django, Turborepo 1-click stacks",
      category: "Actions",
      icon: Sparkles,
      shortcut: "⌘T",
      action: () => {
        onClose();
        if (onOpenTemplates) onOpenTemplates();
      },
    },
    {
      id: "act-mcp",
      title: "Configure AI Assistant (MCP)",
      subtitle: "Connect Claude, Cursor, Antigravity",
      category: "Actions",
      icon: Bot,
      shortcut: "⇧⌘M",
      action: () => {
        onClose();
        if (onOpenMcp) onOpenMcp();
      },
    },
    {
      id: "act-stop",
      title: "Emergency Stop All Processes",
      subtitle: "Halt any active background services and jobs",
      category: "Actions",
      icon: X,
      action: async () => {
        await stopExecution();
        toast.info("All execution processes stopped");
        onClose();
      },
    },

    // Current Workflow Tasks
    ...tasks.map((t) => ({
      id: `task-${t.id}`,
      title: t.name,
      subtitle: `${t.type.toUpperCase()} • ${t.command || "no command"}`,
      category: "Tasks" as const,
      icon: t.type === "service" ? Server : Briefcase,
      action: () => {
        navigate("/tasks");
        onClose();
      },
    })),
  ];

  const filteredItems = commandItems.filter((item) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
      item.category.toLowerCase().includes(q)
    );
  });

  // Handle keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredItems.length));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % Math.max(1, filteredItems.length));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (filteredItems[selectedIndex]) {
          filteredItems[selectedIndex].action();
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, selectedIndex, filteredItems]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-black/80 backdrop-blur-sm p-4 font-sans animate-in fade-in duration-100">
      <div 
        className="w-full max-w-2xl bg-card border border-white/15 shadow-2xl flex flex-col overflow-hidden"
        style={{ borderRadius: 0 }}
      >
        {/* Search Input Bar */}
        <div className="flex items-center px-4 py-3 border-b border-white/10 bg-background/60">
          <Search className="w-4 h-4 text-muted-foreground mr-3 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Type a command, task name, or navigation target..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground/60 outline-none font-mono"
          />
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground bg-white/5 border border-white/10">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="max-h-96 overflow-y-auto p-2 divide-y divide-white/[0.03]">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground font-mono">
              No matching commands or tasks found.
            </div>
          ) : (
            filteredItems.map((item, index) => {
              const Icon = item.icon;
              const isSelected = index === selectedIndex;
              return (
                <div
                  key={item.id}
                  onClick={() => item.action()}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={`flex items-center justify-between px-3 py-2.5 cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-accent/10 border-l-2 border-accent text-foreground"
                      : "text-muted-foreground hover:bg-white/[0.02]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-1.5 border shrink-0 ${
                        isSelected
                          ? "border-accent/40 bg-accent/20 text-accent"
                          : "border-white/10 bg-white/5 text-muted-foreground"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground truncate flex items-center gap-2">
                        <span>{item.title}</span>
                        <span className="text-[9px] font-mono uppercase px-1 py-0.2 bg-white/5 text-muted-foreground/70 border border-white/5">
                          {item.category}
                        </span>
                      </div>
                      {item.subtitle && (
                        <p className="text-[11px] font-mono text-muted-foreground/60 truncate mt-0.5">
                          {item.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.shortcut && (
                      <kbd className="text-[9px] font-mono px-1.5 py-0.5 bg-white/5 border border-white/10 text-muted-foreground">
                        {item.shortcut}
                      </kbd>
                    )}
                    {isSelected && <ArrowRight className="w-3 h-3 text-accent" />}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer shortcuts hint */}
        <div className="px-4 py-2 border-t border-white/10 bg-background/40 flex items-center justify-between text-[10px] font-mono text-muted-foreground/70">
          <div className="flex items-center gap-4">
            <span><kbd className="text-foreground/90 font-bold">↑↓</kbd> navigate</span>
            <span><kbd className="text-foreground/90 font-bold">↵</kbd> select</span>
            <span><kbd className="text-foreground/90 font-bold">esc</kbd> close</span>
          </div>
          <span className="text-accent/80 font-bold tracking-wider uppercase">
            Orchestra Quick Command
          </span>
        </div>
      </div>
    </div>
  );
}
