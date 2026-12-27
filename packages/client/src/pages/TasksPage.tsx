import { useTasks } from "@/hooks/useTasks";
import { DependencyGraph } from "@/components/workflow/GraphUI";
import { Button } from "@/components/ui/button";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  Folder,
  FileCode,
  Save,
  Check,
  Copy,
  Server,
  Briefcase,
  Layers,
  Plus,
  X,
} from "lucide-react";
import { useState, useEffect, useCallback, useRef } from "react";
import { Task } from "@/types";
import { useWorkflowStore } from "@/store/useAppStore";
import { useQueryClient } from "@tanstack/react-query";
import { downloadYaml } from "@/api/tasks";
import { toast } from "@/components/common/Toast";

interface TasksPageProps {
  onOpenTemplates?: () => void;
  onOpenCommandPalette?: () => void;
}

export default function TasksPage({
  onOpenTemplates,
}: TasksPageProps) {
  const { data } = useTasks();

  const workflowName = useWorkflowStore((s) => s.workflowName);
  const setWorkflowName = useWorkflowStore((s) => s.setWorkflowName);
  const workflowFolder = useWorkflowStore((s) => s.workflowFolder);
  const setWorkflowFolder = useWorkflowStore((s) => s.setWorkflowFolder);
  const addRecentWorkflow = useWorkflowStore((s) => s.addRecentWorkflow);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [search, setSearch] = useState("");
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const tasks = data?.tasks ?? [];
  const dependencies = data?.dependencies ?? [];

  const filteredTasks = (tasks || []).filter((t) =>
    (t?.name || t?.id || "").toLowerCase().includes(search.toLowerCase()),
  );

  const queryClient = useQueryClient();
  const [workspaceDir, setWorkspaceDir] = useState<string>(
    () => workflowFolder || localStorage.getItem("workspaceDir") || "",
  );

  useEffect(() => {
    if (workflowFolder && workflowFolder !== workspaceDir) {
      setWorkspaceDir(workflowFolder);
    }
  }, [workflowFolder]);
  const [workspaceWorkflows, setWorkspaceWorkflows] = useState<string[]>([]);
  const [yamlOpen, setYamlOpen] = useState(false);
  const [yamlCode, setYamlCode] = useState("");
  const [yamlError, setYamlError] = useState<string | null>(null);
  const [copiedYaml, setCopiedYaml] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const loadWorkflows = async (dir: string) => {
    if (!dir) return;
    try {
      if (window.api?.listWorkspace) {
        const list = await window.api.listWorkspace(dir);
        setWorkspaceWorkflows(list);
      }
    } catch (e) {
      console.error("Failed to list workspace workflows:", e);
    }
  };

  useEffect(() => {
    if (workspaceDir) {
      loadWorkflows(workspaceDir);
    }
  }, [workspaceDir]);

  const handleSelectWorkspaceDir = async () => {
    if (window.api?.selectFolder) {
      const dir = await window.api.selectFolder();
      if (dir) {
        setWorkspaceDir(dir);
        setWorkflowFolder(dir);
      }
    }
  };

  const handleLoadWorkflow = async (name: string) => {
    if (window.api?.loadWorkspaceWorkflow) {
      const res = await window.api.loadWorkspaceWorkflow(workspaceDir, name);
      if (res.ok) {
        setWorkflowName(name);
        queryClient.invalidateQueries({ queryKey: ["tasks"] });
        toast.success(`Loaded workflow "${name}"`);
      } else {
        toast.error(`Load failed: ${res.error}`);
      }
    }
  };

  const handleOpenNewStep = useCallback(() => {
    const nextNum = (tasks || []).length + 1;
    const defaultTask: Task = {
      id: `task_temp_${Date.now()}`,
      name: `task_${nextNum}`,
      command: "npm run dev",
      cwd: workflowFolder || workspaceDir || ".",
      type: "service",
      status: "idle",
      dependsOn: [],
      watch: true,
      ready: { kind: "port", port: 3000 },
    };
    setEditingTask(defaultTask);
  }, [tasks?.length, workspaceDir]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;
      if (isCmdOrCtrl && e.key.toLowerCase() === "n" && !e.shiftKey) {
        const activeEl = document.activeElement;
        const isInput = activeEl?.tagName === "INPUT" || activeEl?.tagName === "TEXTAREA";
        if (!isInput) {
          e.preventDefault();
          handleOpenNewStep();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleOpenNewStep]);

  const handleSaveWorkflow = async () => {
    if (!workspaceDir) {
      toast.error("Please select a workspace directory first.");
      return;
    }
    const name = workflowName || "untitled";
    if (window.api?.saveWorkspaceWorkflow) {
      const res = await window.api.saveWorkspaceWorkflow(workspaceDir, name);
      if (res.ok) {
        toast.success(`Workflow "${name}" saved successfully to workspace!`);
        loadWorkflows(workspaceDir);
      } else {
        toast.error(`Save failed: ${res.error}`);
      }
    }
  };

  const toggleYamlPanel = async () => {
    if (!yamlOpen) {
      try {
        const text = await downloadYaml(workflowName || "temp-workflow");
        setYamlCode(text);
        setYamlError(null);
      } catch (e) {
        console.error(e);
      }
    }
    setYamlOpen(!yamlOpen);
  };

  const handleCopyYaml = () => {
    navigator.clipboard.writeText(yamlCode);
    setCopiedYaml(true);
    toast.success("YAML copied to clipboard");
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopiedYaml(false), 2000);
  };

  const handleYamlChange = async (val: string) => {
    setYamlCode(val);
    try {
      const result = await window.api.importYaml(val);
      if (result && result.ok) {
        setYamlError(null);
        queryClient.invalidateQueries({ queryKey: ["tasks"] });
      } else {
        setYamlError("Validation failed");
      }
    } catch (e: any) {
      setYamlError(e.message || "Invalid YAML syntax");
    }
  };

  useEffect(() => {
    if (yamlOpen && !yamlError) {
      downloadYaml(workflowName || "temp-workflow").then((text) => {
        setYamlCode((prev) => (text.trim() !== prev.trim() ? text : prev));
      });
    }
  }, [tasks, dependencies, workflowName, yamlOpen, yamlError]);

  useEffect(() => {
    if (tasks.length > 0) {
      const name = workflowName || "untitled-workflow";
      const fileName =
        name.endsWith(".yaml") || name.endsWith(".yml") ? name : `${name}.yaml`;
      const entry = {
        name: fileName,
        path: workspaceDir ? `${workspaceDir}/${fileName}` : `./${fileName}`,
        taskCount: tasks.length,
        status: "idle" as const,
        lastRun: "Just now",
      };
      addRecentWorkflow(entry);
      if (window.api?.addRecentWorkflow) {
        window.api.addRecentWorkflow(entry).catch(console.error);
      }
    }
  }, [workflowName, tasks.length]);

  return (
    <div className="flex flex-col h-full w-full bg-background font-sans select-none overflow-hidden">
      <div className="h-9 bg-card/50 border-b border-white/10 px-3 flex items-center justify-between shrink-0">
        <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground tabular-nums">
          {tasks.length} {tasks.length === 1 ? "Task" : "Tasks"} • {dependencies.length}{" "}
          {dependencies.length === 1 ? "Dependency" : "Dependencies"}
        </span>

        <div className="flex items-center gap-1.5">
          {workspaceDir && (
            <Button
              onClick={handleSaveWorkflow}
              variant="outline"
              size="sm"
              className="h-7 rounded-none font-mono text-[10px] uppercase border-white/10 hover:border-white/30 text-foreground flex items-center gap-1.5 cursor-pointer px-2.5"
            >
              <Save className="w-3 h-3 text-muted-foreground" />
              <span>Save</span>
            </Button>
          )}

          <Button
            onClick={toggleYamlPanel}
            variant="outline"
            size="sm"
            className={`h-7 rounded-none font-mono text-[10px] uppercase border-white/10 cursor-pointer flex items-center gap-1.5 px-2.5 ${
              yamlOpen
                ? "bg-accent text-background font-bold border-accent"
                : "hover:border-white/30 text-foreground"
            }`}
          >
            <FileCode className="w-3 h-3" />
            <span>YAML</span>
          </Button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden relative">
        <div
          className={`border-r border-white/10 bg-card/60 backdrop-blur-md transition-all duration-200 flex flex-col z-30 ${
            sidebarOpen ? "w-72" : "w-12"
          }`}
        >
          <div className="flex items-center justify-between p-3 border-b border-white/10 h-12 bg-background/40">
            {sidebarOpen ? (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <Layers className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="text-xs font-semibold text-foreground truncate tabular-nums">
                    Tasks ({filteredTasks.length})
                  </span>
                </div>

                <button
                  onClick={() => setSidebarOpen(false)}
                  className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-white/5 transition-colors cursor-pointer"
                  title="Collapse sidebar"
                >
                  <ChevronLeft size={15} />
                </button>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 mx-auto">
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-white/5 transition-colors cursor-pointer"
                  title="Expand sidebar"
                >
                  <ChevronRight size={15} />
                </button>
                <button
                  onClick={handleOpenNewStep}
                  className="p-1.5 text-accent hover:bg-accent hover:text-background transition-colors cursor-pointer"
                  title="Add Task (⌘N)"
                >
                  <Plus size={15} />
                </button>
              </div>
            )}
          </div>

          {sidebarOpen && (
            <>
              <div className="p-3 border-b border-white/5 bg-background/20 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-mono text-muted-foreground/80 uppercase tracking-wider">
                    Workspace Folder
                  </span>
                  <button
                    onClick={handleSelectWorkspaceDir}
                    className="text-[9px] font-mono text-accent hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Folder className="w-3 h-3" />
                    <span>Change</span>
                  </button>
                </div>
                <div className="text-[10px] font-mono text-muted-foreground/90 truncate bg-black/40 px-2 py-1 border border-white/5">
                  {workspaceDir || "No folder selected"}
                </div>

                {workspaceDir && workspaceWorkflows.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-white/5 space-y-1">
                    <span className="text-[8px] font-mono text-muted-foreground/60 uppercase tracking-widest block">
                      Files:
                    </span>
                    <div className="max-h-24 overflow-y-auto space-y-0.5">
                      {workspaceWorkflows.map((name) => (
                        <div
                          key={name}
                          onClick={() => handleLoadWorkflow(name)}
                          className={`text-[10px] font-mono px-2 py-1 cursor-pointer truncate transition-colors ${
                            workflowName === name
                              ? "text-accent font-bold bg-accent/10 border-l border-accent"
                              : "text-muted-foreground hover:text-foreground hover:bg-white/[0.02]"
                          }`}
                        >
                          {name}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-2.5 border-b border-white/5 bg-background/10">
                <div className="flex items-center gap-2 bg-black/40 border border-white/10 px-2.5 py-1 text-xs">
                  <Search size={13} className="text-muted-foreground shrink-0" />
                  <input
                    className="bg-transparent outline-none text-xs font-mono text-foreground placeholder:text-muted-foreground/50 w-full"
                    placeholder="Search tasks..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-white/[0.03] p-1">
                {filteredTasks.length === 0 ? (
                  <div className="p-6 text-center text-xs font-mono text-muted-foreground/60">
                    No matching tasks found.
                  </div>
                ) : (
                  filteredTasks.map((t) => {
                    const isSelected = editingTask?.id === t.id;
                    const isService = t.type === "service";
                    const Icon = isService ? Server : Briefcase;
                    return (
                      <div
                        key={t.id}
                        onClick={() => setEditingTask(t)}
                        className={`p-2.5 cursor-pointer transition-colors group ${
                          isSelected
                            ? "bg-accent/10 border-l-2 border-accent"
                            : "hover:bg-white/[0.02]"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <Icon
                              size={12}
                              className={isService ? "text-accent" : "text-muted-foreground"}
                            />
                            <span className="text-xs font-mono font-bold text-foreground group-hover:text-accent transition-colors truncate">
                              {t.name}
                            </span>
                          </div>
                          <span
                            className={`text-[8px] font-mono uppercase px-1 py-0.2 border ${
                              isService
                                ? "bg-accent/10 border-accent/20 text-accent"
                                : "bg-white/5 border-white/5 text-muted-foreground"
                            }`}
                          >
                            {isService ? "SVC" : "JOB"}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-muted-foreground/60 truncate pl-5">
                          {t.command || "no command"}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex-1 relative flex">
          <DependencyGraph
            apiData={{ tasks, dependencies }}
            editingTask={editingTask}
            setEditingTask={setEditingTask}
            onOpenTemplates={onOpenTemplates}
            onOpenNewTask={handleOpenNewStep}
          />

          {yamlOpen && (
            <div className="w-96 border-l border-white/10 bg-[#0d0d0f] flex flex-col z-40 animate-in slide-in-from-right duration-150">
              <div className="p-3 border-b border-white/10 bg-background/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileCode className="w-4 h-4 text-accent" />
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">
                    YAML Specification
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyYaml}
                    aria-label="Copy YAML"
                    className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-white/5 transition-colors cursor-pointer"
                    title="Copy YAML"
                  >
                    {copiedYaml ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setYamlOpen(false)}
                    aria-label="Close YAML panel"
                    className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="px-3 py-1.5 bg-black/60 border-b border-white/5 flex items-center justify-between text-[10px] font-mono">
                <span className="text-muted-foreground">Live 2-Way Sync</span>
                {yamlError ? (
                  <span className="text-red-400 font-bold uppercase">{yamlError}</span>
                ) : (
                  <span className="text-emerald-400 font-bold uppercase">SYNTAX VALID</span>
                )}
              </div>

              <textarea
                className="flex-1 w-full bg-black/80 p-3 font-mono text-[11px] text-emerald-400/90 outline-none resize-none leading-relaxed select-text"
                value={yamlCode}
                onChange={(e) => handleYamlChange(e.target.value)}
                placeholder="# Enter workflow YAML specification..."
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
