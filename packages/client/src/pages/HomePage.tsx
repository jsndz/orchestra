import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Plus,
  Upload,
  Play,
  History,
  ArrowRight,
  Sparkles,
  Bot,
  FolderGit2,
  Trash2,
} from "lucide-react";
import { useWorkflowStore, RecentWorkflow } from "@/store/useAppStore";
import { useModalStore } from "@/store/useModalStore";
import { useSettingsStore, type StoredTemplate } from "@/store/useSettingsStore";
import { uploadYaml } from "@/api/tasks";
import { toast } from "@/components/common/Toast";

interface HomePageProps {
  onOpenTemplates?: () => void;
  onOpenCommandPalette?: () => void;
}

export default function HomePage({ onOpenTemplates }: HomePageProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setMcpOpen = useModalStore((s) => s.setMcpOpen);
  const setCreateWorkflowOpen = useModalStore((s) => s.setCreateWorkflowOpen);
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const {
    setWorkflowName,
    recentWorkflows,
    addRecentWorkflow,
    deleteRecentWorkflow,
  } = useWorkflowStore();
  const templates = useSettingsStore((s) => s.templates);
  const [diskRecents, setDiskRecents] = useState<RecentWorkflow[]>([]);

  useEffect(() => {
    if (window.api?.getRecentWorkflows) {
      window.api
        .getRecentWorkflows()
        .then((list) => {
          if (list && Array.isArray(list) && list.length > 0) {
            setDiskRecents(list);
          }
        })
        .catch(console.error);
    }
  }, []);

  const rawRecents = diskRecents.length > 0 ? diskRecents : recentWorkflows;
  const displayRecents = (rawRecents || []).slice(0, 5);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;
      if (!isCmdOrCtrl) return;
      const activeEl = document.activeElement;
      const isTyping =
        activeEl?.tagName === "INPUT" || activeEl?.tagName === "TEXTAREA";
      if (isTyping) return;

      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setCreateWorkflowOpen(true);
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
  }, [setCreateWorkflowOpen, onOpenTemplates, setMcpOpen]);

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

  const handleLoadTemplate = async (tmpl: StoredTemplate) => {
    try {
      const res = await window.api.importYaml(tmpl.yaml);
      if (res?.ok) {
        setWorkflowName(tmpl.name);
        const entry = {
          name: `${tmpl.name}.yaml`,
          path: `./${tmpl.name}.yaml`,
          taskCount: tmpl.taskCount,
          status: "idle" as const,
          lastRun: "Just now",
        };
        addRecentWorkflow(entry);
        if (window.api?.addRecentWorkflow) {
          await window.api.addRecentWorkflow(entry);
        }
        queryClient.invalidateQueries({ queryKey: ["tasks"] });
        toast.success(`Loaded "${tmpl.name}"`);
        navigate("/tasks");
      } else {
        toast.error("Failed to parse template YAML");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to load template");
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    if (!isDragging) setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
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

  const handleFileInputChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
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

  const handleDeleteRecent = async (
    e: React.MouseEvent,
    wf: RecentWorkflow,
  ) => {
    e.stopPropagation();
    deleteRecentWorkflow(wf.id);
    deleteRecentWorkflow(wf.name);
    setDiskRecents((prev) =>
      prev.filter((item) => item.id !== wf.id && item.name !== wf.name),
    );
    if (window.api?.deleteRecentWorkflow) {
      try {
        const updated = await window.api.deleteRecentWorkflow(wf.name);
        if (Array.isArray(updated)) setDiskRecents(updated);
      } catch {}
    }
    toast.info(`Deleted "${wf.name}"`);
  };

  return (
    <main
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="h-full w-full bg-background text-foreground relative overflow-y-auto overflow-x-hidden font-sans"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".yaml,.yml"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {isDragging && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 pointer-events-none">
          <div className="px-10 py-8 border border-dashed border-accent bg-background text-center">
            <Upload className="w-6 h-6 text-accent mx-auto mb-2" />
            <p className="text-xs font-mono font-bold text-accent uppercase tracking-widest">
              Drop workflow YAML to import
            </p>
          </div>
        </div>
      )}

      <div className="max-w-4xl mx-auto px-8 py-12 space-y-12">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Orchestra
            </h1>
            <p className="text-sm text-muted-foreground">
              Build and run local development workflows, or connect an AI agent via MCP.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Button
              type="button"
              onClick={() => setCreateWorkflowOpen(true)}
              className="h-9 px-4 rounded-none bg-accent text-background hover:bg-accent/90 font-mono text-[11px] font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer active:scale-[0.96] transition-[transform,background-color]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Workflow</span>
              <kbd className="hidden sm:inline text-[9px] font-mono opacity-60 ml-0.5">
                ⌘N
              </kbd>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-3.5 rounded-none border-white/15 bg-transparent hover:bg-white/5 text-foreground font-mono text-[11px] uppercase tracking-wider flex items-center gap-2 cursor-pointer active:scale-[0.96] transition-[transform,background-color]"
            >
              <Upload className="w-3.5 h-3.5 text-muted-foreground" />
              <span>Import YAML</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/agent")}
              className="h-9 px-3.5 rounded-none border-white/15 bg-transparent hover:bg-white/5 text-foreground font-mono text-[11px] uppercase tracking-wider flex items-center gap-2 cursor-pointer active:scale-[0.96] transition-[transform,background-color]"
            >
              <Bot className="w-3.5 h-3.5 text-accent" />
              <span>AI Agent</span>
            </Button>
          </div>
        </header>

        <section className="space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <div className="flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-wider text-foreground">
              <History className="w-3.5 h-3.5 text-muted-foreground" />
              <span>Recent Workflows</span>
            </div>
            <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
              {displayRecents.length} of 5
            </span>
          </div>

          {displayRecents.length === 0 ? (
            <div className="py-8 text-xs font-mono text-muted-foreground/70">
              No recent workflows yet. Create a workflow, import a YAML file, or start from a template below.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {displayRecents.map((wf) => (
                <div
                  key={wf.id}
                  onClick={() => handleSelectRecent(wf)}
                  className="py-2.5 px-2 -mx-2 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FolderGit2 className="w-3.5 h-3.5 text-muted-foreground group-hover:text-accent transition-colors shrink-0" />
                    <div className="min-w-0 flex items-baseline gap-3">
                      <span className="text-sm font-medium text-foreground group-hover:text-accent transition-colors truncate">
                        {wf.name}
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground/60 truncate hidden sm:inline">
                        {wf.path}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                      {wf.taskCount} {wf.taskCount === 1 ? "task" : "tasks"}
                    </span>
                    <div className="flex items-center gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
                      <Button
                        type="button"
                        onClick={(e) => handleRunRecent(e, wf)}
                        size="sm"
                        className="h-6 px-2.5 rounded-none bg-accent text-background hover:bg-accent/90 font-mono text-[10px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                        <span>Run</span>
                      </Button>
                      <Button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectRecent(wf);
                        }}
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 rounded-none font-mono text-[10px] uppercase text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        Edit
                      </Button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteRecent(e, wf)}
                        aria-label={`Delete workflow ${wf.name}`}
                        title="Delete workflow"
                        className="h-6 w-6 inline-flex items-center justify-center text-muted-foreground/60 hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <div className="flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-wider text-foreground">
              <Sparkles className="w-3.5 h-3.5 text-muted-foreground" />
              <span>Templates</span>
            </div>
            <button
              type="button"
              onClick={() => navigate("/templates")}
              className="text-[11px] font-mono text-muted-foreground hover:text-accent inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>Browse all</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {templates.length === 0 ? (
            <div className="py-4 text-xs font-mono text-muted-foreground/70">
              No templates saved. Add one in Settings.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {templates.slice(0, 3).map((tmpl) => (
                <button
                  key={tmpl.id}
                  type="button"
                  onClick={() => handleLoadTemplate(tmpl)}
                  className="text-left py-2.5 px-3 border-l border-white/15 hover:border-accent hover:bg-white/[0.02] transition-colors cursor-pointer group"
                >
                  <div className="text-xs font-medium text-foreground group-hover:text-accent transition-colors truncate">
                    {tmpl.name}
                  </div>
                  <div className="text-[11px] font-mono text-muted-foreground/70 mt-0.5 tabular-nums">
                    {tmpl.category} · {tmpl.taskCount}{" "}
                    {tmpl.taskCount === 1 ? "task" : "tasks"}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
