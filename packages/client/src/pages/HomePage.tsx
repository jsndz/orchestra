import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  PlusCircle,
  Upload,
  Play,
  FolderGit2,
  History,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { useWorkflowStore, RecentWorkflow } from "@/store/useAppStore";
import { useModalStore } from "@/store/useModalStore";
import { uploadYaml } from "@/api/tasks";
import { toast } from "@/components/common/Toast";

interface HomePageProps {
  onOpenTemplates?: () => void;
  onOpenCommandPalette?: () => void;
}

export default function HomePage({
  onOpenTemplates,
}: HomePageProps) {
  const navigate = useNavigate();
  const setMcpOpen = useModalStore((s) => s.setMcpOpen);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { setWorkflowName, recentWorkflows, addRecentWorkflow } = useWorkflowStore();
  const [diskRecents, setDiskRecents] = useState<RecentWorkflow[]>([]);

  // Load persistent recent workflows from Electron disk storage
  useEffect(() => {
    if (window.api?.getRecentWorkflows) {
      window.api.getRecentWorkflows().then((list) => {
        if (list && Array.isArray(list) && list.length > 0) {
          setDiskRecents(list);
        }
      }).catch(console.error);
    }
  }, []);

  const rawRecents = diskRecents.length > 0 ? diskRecents : recentWorkflows;
  const displayRecents = rawRecents || [];

  // Keyboard Shortcuts Handler (⌘N, ⌘O, ⌘T, ⇧⌘M)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;
      if (!isCmdOrCtrl) return;

      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setWorkflowName("untitled_sequence");
        navigate("/tasks");
      } else if (e.key.toLowerCase() === "o") {
        e.preventDefault();
        fileInputRef.current?.click();
      } else if (e.key.toLowerCase() === "t" && !e.shiftKey) {
        e.preventDefault();
        if (onOpenTemplates) onOpenTemplates();
      } else if (e.key.toLowerCase() === "m" && e.shiftKey) {
        e.preventDefault();
        setMcpOpen(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navigate, setWorkflowName, onOpenTemplates, setMcpOpen]);

  // File Process Helper for File Drop & Select
  const handleProcessFile = async (file: File) => {
    try {
      const res: any = await uploadYaml(file);
      if (res && res.ok === false) {
        toast.error(`Invalid workflow YAML: ${res.error || "Syntax error"}`);
        return;
      }
      const name = file.name.replace(/\.(yaml|yml)$/i, "");
      setWorkflowName(name);

      const entry = {
        name: file.name,
        path: `./${file.name}`,
        taskCount: 4,
        status: "idle" as const,
        lastRun: "Just now",
      };

      addRecentWorkflow(entry);
      if (window.api?.addRecentWorkflow) {
        const updated = await window.api.addRecentWorkflow(entry);
        if (updated) setDiskRecents(updated);
      }

      toast.success(`Workflow "${name}" loaded`);
      navigate("/tasks");
    } catch (err: any) {
      console.error("Failed to load workflow file:", err);
      toast.error(err?.message || "Failed to load workflow file");
    }
  };

  // File Drag and Drop Handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.name.endsWith(".yaml") || file.name.endsWith(".yml")) {
        await handleProcessFile(file);
      } else {
        toast.error("Please drop a .yaml or .yml file");
      }
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await handleProcessFile(file);
    }
    e.target.value = "";
  };

  const handleSelectRecent = (wf: RecentWorkflow) => {
    setWorkflowName(wf.name.replace(/\.(yaml|yml)$/i, ""));
    navigate("/tasks");
  };

  const handleRunRecent = (e: React.MouseEvent, wf: RecentWorkflow) => {
    e.stopPropagation();
    setWorkflowName(wf.name.replace(/\.(yaml|yml)$/i, ""));
    navigate("/execution");
  };

  return (
    <main
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="h-full w-full flex flex-col justify-between bg-background text-foreground selection:bg-accent/30 selection:text-white relative overflow-y-auto overflow-x-hidden font-sans"
    >
      {/* Subtle Architectural Grid Pattern */}
      <div
        className="absolute inset-0 opacity-[0.025] pointer-events-none z-0"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.2) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.2) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
        }}
      />

      {/* Hidden File Input for ⌘O */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".yaml,.yml"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* MAIN CONTENT AREA */}
      <div className="w-full max-w-5xl mx-auto px-6 py-8 flex flex-col items-center flex-1 justify-center z-10 space-y-8">
        {/* HERO SECTION */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div
            className="relative group cursor-pointer"
            onClick={() => {
              setWorkflowName("untitled_sequence");
              navigate("/tasks");
            }}
          >
            <div className="absolute inset-0 bg-accent/15 blur-2xl rounded-none scale-75 group-hover:scale-110 transition-all duration-500" />
            <img
              src="./icon.png"
              alt="Orchestra Icon"
              className="w-16 h-16 sm:w-20 sm:h-20 object-contain filter grayscale brightness-200 group-hover:scale-105 transition-transform duration-300 relative z-10"
            />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground leading-none">
              Orchestra
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground font-sans">
              Run, connect, and monitor your local development services in one place.
            </p>
          </div>
        </div>

        {/* 3 PRIMARY ACTION CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-3xl">
          {/* Card 1: New Workflow */}
          <div
            onClick={() => {
              setWorkflowName("untitled_sequence");
              navigate("/tasks");
            }}
            className="p-5 bg-card/60 border border-white/10 hover:border-accent hover:bg-card/90 transition-all cursor-pointer group flex flex-col justify-between space-y-4"
          >
            <div className="space-y-2">
              <div className="w-8 h-8 flex items-center justify-center bg-accent/10 border border-accent/20 text-accent group-hover:bg-accent group-hover:text-background transition-colors">
                <PlusCircle className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">
                Create Blank
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Build a multi-step workflow from scratch with connected steps.
              </p>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
              <span className="group-hover:text-accent transition-colors flex items-center gap-1 font-bold">
                Start Canvas <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
              </span>
              <kbd className="px-1.5 py-0.5 bg-white/5 border border-white/10">⌘N</kbd>
            </div>
          </div>

          {/* Card 2: Open YAML */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="p-5 bg-card/60 border border-white/10 hover:border-white/30 hover:bg-card/90 transition-all cursor-pointer group flex flex-col justify-between space-y-4"
          >
            <div className="space-y-2">
              <div className="w-8 h-8 flex items-center justify-center bg-white/5 border border-white/10 text-foreground group-hover:border-accent/40 group-hover:text-accent transition-colors">
                <Upload className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">
                Import YAML
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Open an existing <code className="font-mono text-accent">.orchestra.yaml</code> or drop a file anywhere.
              </p>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
              <span className="group-hover:text-foreground transition-colors flex items-center gap-1 font-bold">
                Browse Files <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
              </span>
              <kbd className="px-1.5 py-0.5 bg-white/5 border border-white/10">⌘O</kbd>
            </div>
          </div>

          {/* Card 3: Starter Templates */}
          <div
            onClick={() => {
              if (onOpenTemplates) onOpenTemplates();
            }}
            className="p-5 bg-card/60 border border-white/10 hover:border-accent hover:bg-card/90 transition-all cursor-pointer group flex flex-col justify-between space-y-4"
          >
            <div className="space-y-2">
              <div className="w-8 h-8 flex items-center justify-center bg-accent/10 border border-accent/20 text-accent group-hover:bg-accent group-hover:text-background transition-colors">
                <Sparkles className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">
                Templates
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                1-click launch popular stacks: Next.js + Postgres, Django + Celery, Turborepo.
              </p>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
              <span className="group-hover:text-accent transition-colors flex items-center gap-1 font-bold">
                View Stacks <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
              </span>
              <kbd className="px-1.5 py-0.5 bg-white/5 border border-white/10">⌘T</kbd>
            </div>
          </div>
        </div>

        {/* DRAG AND DROP NOTIFICATION AREA */}
        {isDragging && (
          <div className="w-full max-w-3xl p-6 border-2 border-dashed border-accent bg-accent/15 text-center animate-in fade-in duration-150">
            <Upload className="w-8 h-8 text-accent mx-auto animate-bounce mb-2" />
            <p className="text-xs font-mono font-bold text-accent tracking-widest uppercase">
              DROP WORKFLOW YAML TO LOAD & INSPECT
            </p>
          </div>
        )}

        {/* RECENT WORKFLOWS / WORKSPACES HUB */}
        <div className="w-full max-w-3xl space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-foreground">
              <History className="w-3.5 h-3.5 text-accent" />
              <span>Recent Workflows</span>
            </div>
            <span className="text-[10px] font-mono text-muted-foreground tracking-wider uppercase">
              {displayRecents.length} Available
            </span>
          </div>

          <div className="bg-card/50 border border-white/10 divide-y divide-white/5 shadow-xl">
            {displayRecents.length === 0 ? (
              <div className="p-8 text-center text-xs font-mono text-muted-foreground space-y-2">
                <p>No recent workflows found in storage.</p>
                <p className="text-[11px] text-muted-foreground/60">
                  Click <strong className="text-foreground">"Create Blank"</strong> or choose a <strong className="text-accent">"Template"</strong> to get started.
                </p>
              </div>
            ) : (
              displayRecents.map((wf) => (
                <div
                  key={wf.id}
                  onClick={() => handleSelectRecent(wf)}
                  className="p-3.5 flex items-center justify-between hover:bg-white/[0.03] transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="p-2 bg-background border border-white/10 text-accent group-hover:border-accent/40 transition-colors shrink-0">
                      <FolderGit2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold font-mono text-foreground group-hover:text-accent transition-colors truncate">
                          {wf.name}
                        </span>
                        <Badge
                          variant="outline"
                          className="text-[9px] py-0 px-1.5 h-4 border-white/10 text-muted-foreground font-mono rounded-none"
                        >
                          {wf.taskCount} Steps
                        </Badge>
                      </div>
                      <p className="text-[10px] font-mono text-muted-foreground/60 truncate">
                        {wf.path}
                      </p>
                    </div>
                  </div>

                  {/* Inline Action Buttons */}
                  <div className="flex items-center gap-2 opacity-80 group-hover:opacity-100 transition-opacity">
                    <Button
                      onClick={(e) => handleRunRecent(e, wf)}
                      size="sm"
                      className="h-7 text-[10px] font-mono uppercase bg-accent text-background hover:bg-accent/90 rounded-none px-3 font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Run</span>
                    </Button>
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectRecent(wf);
                      }}
                      variant="outline"
                      size="sm"
                      className="h-7 text-[10px] font-mono uppercase border-white/10 hover:border-white/30 text-foreground rounded-none px-2.5 cursor-pointer"
                    >
                      <span>Edit</span>
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

    </main>
  );
}
