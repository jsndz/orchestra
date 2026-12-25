import { useState, useEffect, useCallback } from "react";
import { Task, ReadyWhen } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  X,
  Server,
  Briefcase,
  FolderOpen,
  Plus,
  Trash2,
  Link2,
  Sparkles,
} from "lucide-react";
import { toast } from "@/components/common/Toast";
import { STEP_PRESETS, type StepPreset } from "./drawer/presets";

interface NodeDrawerProps {
  task: Task | null;
  allTasks?: Task[];
  isOpen: boolean;
  isNew?: boolean;
  onClose: () => void;
  onSave: (taskId: string, updates: Partial<Task>, dependencies: string[]) => Promise<void>;
  onDelete: (taskId: string) => Promise<void>;
}

type TabType = "general" | "health" | "env" | "deps";

export default function NodeDrawer({
  task,
  allTasks = [],
  isOpen,
  isNew = false,
  onClose,
  onSave,
  onDelete,
}: NodeDrawerProps) {
  const isCreateMode = Boolean(isNew || task?.id?.startsWith("task_temp_"));
  const [activeTab, setActiveTab] = useState<TabType>("general");

  // Form State
  const [name, setName] = useState("");
  const [type, setType] = useState<"job" | "service">("job");
  const [folder, setFolder] = useState("");
  const [command, setCommand] = useState("");
  const [onwatch, setOnwatch] = useState(false);

  // ReadyWhen State
  const [readyKind, setReadyKind] = useState<"exit" | "port" | "log" | "http">("exit");
  const [readyPort, setReadyPort] = useState<number>(3000);
  const [readyHttpUrl, setReadyHttpUrl] = useState("http://localhost:3000");
  const [readyHttpCode, setReadyHttpCode] = useState<number>(200);
  const [readyLogMatch, setReadyLogMatch] = useState("");
  const [readyLogIsRegex, setReadyLogIsRegex] = useState(false);

  // Env State
  const [envPairs, setEnvPairs] = useState<{ key: string; value: string }[]>([]);
  const [retries, setRetries] = useState<string>("");
  const [timeoutSec, setTimeoutSec] = useState<string>("");

  // Dependencies State
  const [selectedDeps, setSelectedDeps] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  // Sync state when task changes
  useEffect(() => {
    if (!task) return;

    setActiveTab("general");
    setName(task.name || "");
    setType(task.type || "job");
    setFolder(task.cwd || "");
    setCommand(task.command || "");
    setOnwatch(!!task.watch);

    // Ready
    if (task.ready) {
      setReadyKind(task.ready.kind || "exit");
      if (task.ready.kind === "port") setReadyPort(task.ready.port || 3000);
      else if (task.ready.kind === "http") {
        setReadyHttpUrl(task.ready.url || "http://localhost:3000");
        setReadyHttpCode(task.ready.code || 200);
      } else if (task.ready.kind === "log") {
        setReadyLogMatch(String(task.ready.match || ""));
        setReadyLogIsRegex(!!task.ready.isRegex);
      }
    } else {
      setReadyKind("exit");
    }

    // Env
    const envObj = typeof task.env === "object" && task.env !== null ? task.env : {};
    const pairs = Object.entries(envObj).map(([k, v]) => ({ key: k, value: String(v) }));
    setEnvPairs(pairs);

    setRetries(task.retries !== undefined && task.retries !== null ? String(task.retries) : "");
    setTimeoutSec(task.timeout !== undefined && task.timeout !== null ? String(task.timeout) : "");

    // Dependencies
    setSelectedDeps(Array.isArray(task.dependsOn) ? task.dependsOn : []);
  }, [task]);

  const handlePickFolder = async () => {
    if (window.api?.selectFolder) {
      const dir = await window.api.selectFolder();
      if (dir) setFolder(dir);
    }
  };

  const addEnvRow = () => {
    setEnvPairs([...envPairs, { key: "", value: "" }]);
  };

  const removeEnvRow = (index: number) => {
    setEnvPairs(envPairs.filter((_, i) => i !== index));
  };

  const updateEnvRow = (index: number, field: "key" | "value", val: string) => {
    const next = [...envPairs];
    next[index][field] = val;
    setEnvPairs(next);
  };

  const toggleDep = (depId: string) => {
    if (selectedDeps.includes(depId)) {
      setSelectedDeps(selectedDeps.filter((id) => id !== depId));
    } else {
      setSelectedDeps([...selectedDeps, depId]);
    }
  };

  const applyPreset = (preset: StepPreset) => {
    let candidateName = preset.defaultName;
    let counter = 2;
    while (
      (allTasks || []).some(
        (t) => t && t.id !== task?.id && (t.name || "").toLowerCase() === candidateName.toLowerCase()
      )
    ) {
      candidateName = `${preset.defaultName}-${counter}`;
      counter++;
    }

    setName(candidateName);
    setType(preset.type);
    setCommand(preset.command);
    setOnwatch(preset.onwatch);
    setReadyKind(preset.ready.kind);
    if (preset.ready.kind === "port") {
      setReadyPort(preset.ready.port || 3000);
    } else if (preset.ready.kind === "http") {
      setReadyHttpUrl(preset.ready.url || "http://localhost:3000");
      setReadyHttpCode(preset.ready.code || 200);
    } else if (preset.ready.kind === "log") {
      setReadyLogMatch(String(preset.ready.match || ""));
      setReadyLogIsRegex(Boolean(preset.ready.isRegex));
    }
    toast.success(`Loaded preset: ${preset.label}`);
  };

  const handleSave = useCallback(async () => {
    if (!name.trim()) {
      toast.error("Step name is required");
      return;
    }
    if (!command.trim()) {
      toast.error("Execution command is required");
      return;
    }

    // Build ReadyWhen
    let ready: ReadyWhen;
    if (readyKind === "port") {
      ready = { kind: "port", port: Number(readyPort) || 3000 };
    } else if (readyKind === "http") {
      ready = { kind: "http", url: readyHttpUrl || "http://localhost:3000", code: Number(readyHttpCode) || 200 };
    } else if (readyKind === "log") {
      ready = { kind: "log", match: readyLogMatch, isRegex: readyLogIsRegex };
    } else {
      ready = { kind: "exit" };
    }

    // Build Env
    const envObj: Record<string, string> = {};
    envPairs.forEach(({ key, value }) => {
      if (key.trim()) envObj[key.trim()] = value;
    });

    const updates: Partial<Task> = {
      name: name.trim(),
      type,
      cwd: folder.trim() || ".",
      command: command.trim(),
      watch: onwatch,
      ready,
      env: envObj,
      retries: retries ? Number(retries) : undefined,
      timeout: timeoutSec ? Number(timeoutSec) : undefined,
    };

    try {
      setIsSaving(true);
      const targetId = task?.id || `task_temp_${Date.now()}`;
      await onSave(targetId, updates, selectedDeps);
      onClose();
    } catch (e: any) {
      toast.error(e?.message || "Failed to save step");
    } finally {
      setIsSaving(false);
    }
  }, [name, command, readyKind, readyPort, readyHttpUrl, readyHttpCode, readyLogMatch, readyLogIsRegex, envPairs, type, folder, onwatch, retries, timeoutSec, onSave, task?.id, selectedDeps, onClose]);

  // Global drawer keyboard shortcuts (Esc to close, ⌘↵ / Ctrl+Enter to save)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === "Escape") {
        onClose();
      } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleSave, onClose]);

  const handleDelete = async () => {
    if (!task) return;
    const taskName = task.name || task.id || "this task";
    if (confirm(`Are you sure you want to delete step "${taskName}"?`)) {
      try {
        await onDelete(task.id);
        toast.success(`Step "${taskName}" deleted`);
        onClose();
      } catch (e: any) {
        toast.error(e?.message || "Failed to delete task");
      }
    }
  };

  if (!isOpen || !task) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[480px] bg-card border-l border-white/10 shadow-2xl flex flex-col font-sans animate-in slide-in-from-right duration-200">
      {/* Header */}
      <div className="p-4 border-b border-white/10 bg-background/80 backdrop-blur-md flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 bg-accent/10 border border-accent/20 text-accent shrink-0">
            {type === "service" ? <Server className="w-4 h-4" /> : <Briefcase className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.2 border ${
                isCreateMode
                  ? "bg-accent text-background border-accent font-black shadow-[0_0_8px_rgba(225,244,243,0.3)]"
                  : "bg-white/5 border-white/10 text-muted-foreground"
              }`}>
                {isCreateMode ? "NEW STEP" : "INSPECT"}
              </span>
              <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-foreground truncate">
                {name || (isCreateMode ? "UNTITLED_STEP" : "CONFIGURE_STEP")}
              </h2>
            </div>
            <p className="text-[10px] font-mono text-muted-foreground mt-0.5">
              {type === "service" ? "Long-running daemon process" : "One-off task executing to completion"}
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-white/5 transition-colors cursor-pointer"
          title="Close (Esc)"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs Bar */}
      <div className="flex border-b border-white/10 bg-background/30 text-[11px] font-mono">
        <button
          onClick={() => setActiveTab("general")}
          className={`flex-1 py-2 px-3 border-b-2 font-bold uppercase transition-colors ${
            activeTab === "general"
              ? "border-accent text-accent bg-accent/5"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          General
        </button>
        <button
          onClick={() => setActiveTab("health")}
          className={`flex-1 py-2 px-3 border-b-2 font-bold uppercase transition-colors ${
            activeTab === "health"
              ? "border-accent text-accent bg-accent/5"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Ready When
        </button>
        <button
          onClick={() => setActiveTab("env")}
          className={`flex-1 py-2 px-3 border-b-2 font-bold uppercase transition-colors ${
            activeTab === "env"
              ? "border-accent text-accent bg-accent/5"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Env & Params
        </button>
        <button
          onClick={() => setActiveTab("deps")}
          className={`flex-1 py-2 px-3 border-b-2 font-bold uppercase transition-colors ${
            activeTab === "deps"
              ? "border-accent text-accent bg-accent/5"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Depends On ({selectedDeps.length})
        </button>
      </div>

      {/* Content Form */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {/* Tab 1: General */}
        {activeTab === "general" && (
          <div className="space-y-4">
            {/* Quick Step Presets (Only shown in creation mode) */}
            {isCreateMode && (
              <div className="space-y-2 p-3 bg-white/[0.02] border border-white/10">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-accent" />
                    <Label className="text-[10px] font-mono uppercase tracking-wider text-accent font-bold">
                      Quick Step Presets
                    </Label>
                  </div>
                  <span className="text-[9px] font-mono text-muted-foreground/60">1-click autofill</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {STEP_PRESETS.map((preset) => {
                    const PresetIcon = preset.icon;
                    const isActive = command === preset.command && type === preset.type;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className={`p-2 text-left border transition-all cursor-pointer group relative ${
                          isActive
                            ? "border-accent bg-accent/10"
                            : "border-white/10 bg-background/60 hover:border-white/25 hover:bg-white/[0.04]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <PresetIcon className={`w-3.5 h-3.5 ${isActive ? "text-accent" : "text-muted-foreground group-hover:text-accent"}`} />
                          <span className={`text-[8px] font-mono uppercase px-1 py-0.2 ${preset.type === "service" ? "bg-sky-950/40 text-sky-400 border border-sky-500/30" : "bg-white/5 text-muted-foreground"}`}>
                            {preset.type}
                          </span>
                        </div>
                        <div className="mt-1">
                          <div className={`text-[10px] font-mono font-bold uppercase truncate ${isActive ? "text-accent" : "text-foreground group-hover:text-accent"}`}>
                            {preset.label}
                          </div>
                          <div className="text-[8px] font-mono text-muted-foreground/60 truncate">
                            {preset.description}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {/* Step Name */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                Step Name *
              </Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. postgres, api_server, web_dev"
                className="font-mono text-xs rounded-none bg-background border-white/15 focus-visible:ring-accent"
              />
            </div>

            {/* Task Type Switcher */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                Execution Model
              </Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setType("job")}
                  className={`p-2.5 border text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                    type === "job"
                      ? "border-accent bg-accent/10 text-foreground"
                      : "border-white/10 bg-background/40 text-muted-foreground hover:border-white/20"
                  }`}
                >
                  <Briefcase className="w-4 h-4 mt-0.5 text-accent" />
                  <div>
                    <div className="text-xs font-bold font-mono uppercase">Batch Job</div>
                    <div className="text-[10px] text-muted-foreground">Runs once to completion</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setType("service")}
                  className={`p-2.5 border text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                    type === "service"
                      ? "border-accent bg-accent/10 text-foreground"
                      : "border-white/10 bg-background/40 text-muted-foreground hover:border-white/20"
                  }`}
                >
                  <Server className="w-4 h-4 mt-0.5 text-accent" />
                  <div>
                    <div className="text-xs font-bold font-mono uppercase">Service Daemon</div>
                    <div className="text-[10px] text-muted-foreground">Keeps running continuously</div>
                  </div>
                </button>
              </div>
            </div>

            {/* Working Directory */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                  Working Directory
                </Label>
                <button
                  type="button"
                  onClick={handlePickFolder}
                  className="text-[10px] font-mono text-accent hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Browse Folder</span>
                </button>
              </div>
              <Input
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                placeholder="./ or absolute path"
                className="font-mono text-xs rounded-none bg-background border-white/15 focus-visible:ring-accent"
              />
            </div>

            {/* Execution Command */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                Shell Command *
              </Label>
              <Textarea
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                rows={4}
                placeholder="npm run dev, docker compose up, python app.py..."
                className="font-mono text-xs rounded-none bg-black/60 border-white/15 text-emerald-400 focus-visible:ring-accent leading-relaxed"
              />
            </div>

            {/* Watch Reload Toggle */}
            <div className="pt-2 flex items-center justify-between border-t border-white/5">
              <div>
                <div className="text-xs font-mono font-bold text-foreground">Auto-reload on file change</div>
                <div className="text-[10px] text-muted-foreground">Restarts process when files in directory are modified</div>
              </div>
              <input
                type="checkbox"
                checked={onwatch}
                onChange={(e) => setOnwatch(e.target.checked)}
                className="w-4 h-4 rounded-none accent-accent cursor-pointer"
              />
            </div>
          </div>
        )}

        {/* Tab 2: Health / Ready When */}
        {activeTab === "health" && (
          <div className="space-y-4">
            <div className="space-y-1">
              <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                Downstream Release Condition
              </Label>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                When is this step considered "ready" so dependent tasks can begin execution?
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { id: "exit", label: "Exit Code 0", desc: "Process terminates successfully" },
                { id: "port", label: "TCP Port", desc: "Socket starts listening" },
                { id: "http", label: "HTTP Probe", desc: "Endpoint returns expected status" },
                { id: "log", label: "Log Match", desc: "Stdout prints target string/regex" },
              ].map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setReadyKind(k.id as any)}
                  className={`p-2.5 border text-left cursor-pointer transition-all ${
                    readyKind === k.id
                      ? "border-accent bg-accent/10 text-foreground"
                      : "border-white/10 bg-background/40 text-muted-foreground hover:border-white/20"
                  }`}
                >
                  <div className="text-xs font-mono font-bold uppercase">{k.label}</div>
                  <div className="text-[10px] text-muted-foreground truncate">{k.desc}</div>
                </button>
              ))}
            </div>

            {/* Condition Parameters */}
            {readyKind === "port" && (
              <div className="space-y-1.5 p-3 bg-white/[0.02] border border-white/5">
                <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                  Port Number
                </Label>
                <Input
                  type="number"
                  value={readyPort}
                  onChange={(e) => setReadyPort(Number(e.target.value))}
                  placeholder="3000, 5432, 8080..."
                  className="font-mono text-xs rounded-none bg-background border-white/15 focus-visible:ring-accent"
                />
              </div>
            )}

            {readyKind === "http" && (
              <div className="space-y-3 p-3 bg-white/[0.02] border border-white/5">
                <div className="space-y-1">
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                    Probe URL
                  </Label>
                  <Input
                    value={readyHttpUrl}
                    onChange={(e) => setReadyHttpUrl(e.target.value)}
                    placeholder="http://localhost:3000/health"
                    className="font-mono text-xs rounded-none bg-background border-white/15 focus-visible:ring-accent"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                    Expected HTTP Status
                  </Label>
                  <Input
                    type="number"
                    value={readyHttpCode}
                    onChange={(e) => setReadyHttpCode(Number(e.target.value))}
                    placeholder="200"
                    className="font-mono text-xs rounded-none bg-background border-white/15 focus-visible:ring-accent"
                  />
                </div>
              </div>
            )}

            {readyKind === "log" && (
              <div className="space-y-3 p-3 bg-white/[0.02] border border-white/5">
                <div className="space-y-1">
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                    Matching Log Expression
                  </Label>
                  <Input
                    value={readyLogMatch}
                    onChange={(e) => setReadyLogMatch(e.target.value)}
                    placeholder="e.g. Server listening on port"
                    className="font-mono text-xs rounded-none bg-background border-white/15 focus-visible:ring-accent"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="isRegex"
                    checked={readyLogIsRegex}
                    onChange={(e) => setReadyLogIsRegex(e.target.checked)}
                    className="w-3.5 h-3.5 rounded-none accent-accent cursor-pointer"
                  />
                  <label htmlFor="isRegex" className="text-xs font-mono text-muted-foreground cursor-pointer">
                    Treat expression as regular expression (RegExp)
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Environment & Advanced */}
        {activeTab === "env" && (
          <div className="space-y-4">
            {/* Env Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                  Environment Variables ({envPairs.length})
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addEnvRow}
                  className="h-6 text-[10px] font-mono rounded-none border-white/10 hover:border-accent text-accent px-2 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Var</span>
                </Button>
              </div>

              {envPairs.length === 0 ? (
                <div className="p-4 border border-dashed border-white/10 text-center text-xs font-mono text-muted-foreground">
                  No custom environment variables specified.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {envPairs.map((pair, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <Input
                        value={pair.key}
                        onChange={(e) => updateEnvRow(idx, "key", e.target.value)}
                        placeholder="KEY"
                        className="font-mono text-[11px] rounded-none bg-background border-white/15 h-8 flex-1"
                      />
                      <span className="text-muted-foreground font-mono">=</span>
                      <Input
                        value={pair.value}
                        onChange={(e) => updateEnvRow(idx, "value", e.target.value)}
                        placeholder="VALUE"
                        className="font-mono text-[11px] rounded-none bg-background border-white/15 h-8 flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => removeEnvRow(idx)}
                        className="p-1.5 text-muted-foreground hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Retries and Timeout */}
            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/10">
              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                  Max Retries
                </Label>
                <Input
                  type="number"
                  value={retries}
                  onChange={(e) => setRetries(e.target.value)}
                  placeholder="0"
                  className="font-mono text-xs rounded-none bg-background border-white/15 focus-visible:ring-accent"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                  Timeout (Seconds)
                </Label>
                <Input
                  type="number"
                  value={timeoutSec}
                  onChange={(e) => setTimeoutSec(e.target.value)}
                  placeholder="Unlimited"
                  className="font-mono text-xs rounded-none bg-background border-white/15 focus-visible:ring-accent"
                />
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Dependencies */}
        {activeTab === "deps" && (
          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                Upstream Prerequisites
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Select which tasks must successfully become ready before <strong>"{name}"</strong> is executed:
              </p>
            </div>

            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {(allTasks || [])
                .filter((t) => t && (isCreateMode ? true : t.id !== task?.id))
                .map((otherTask) => {
                  const isChecked = selectedDeps.includes(otherTask.id);
                  const typeLabel = (otherTask.type || "job").toUpperCase();
                  return (
                    <div
                      key={otherTask.id}
                      onClick={() => toggleDep(otherTask.id)}
                      className={`p-2.5 border cursor-pointer flex items-center justify-between transition-colors ${
                        isChecked
                          ? "border-accent bg-accent/10 text-foreground"
                          : "border-white/5 bg-background/30 text-muted-foreground hover:border-white/15"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="w-3.5 h-3.5 rounded-none accent-accent cursor-pointer"
                        />
                        <div>
                          <div className="text-xs font-mono font-bold text-foreground">
                            {otherTask.name || otherTask.id || "Unnamed Task"}
                          </div>
                          <div className="text-[10px] font-mono text-muted-foreground">
                            {typeLabel} • {otherTask.cwd || "."}
                          </div>
                        </div>
                      </div>
                      {isChecked && <Link2 className="w-3.5 h-3.5 text-accent" />}
                    </div>
                  );
                })}
              {(allTasks || []).filter((t) => t && (isCreateMode ? true : t.id !== task?.id)).length === 0 && (
                <div className="p-4 border border-dashed border-white/10 text-center text-xs text-muted-foreground font-mono">
                  No existing steps in workflow to depend on.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Drawer Actions Footer */}
      <div className="p-4 border-t border-white/10 bg-background/90 backdrop-blur-md flex items-center justify-between select-none">
        {!isCreateMode ? (
          <Button
            type="button"
            variant="ghost"
            onClick={handleDelete}
            className="text-red-400 hover:text-red-300 hover:bg-red-950/20 rounded-none text-xs font-mono uppercase h-9 px-3 flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </Button>
        ) : (
          <div className="text-[10px] font-mono text-muted-foreground/60 hidden sm:flex items-center gap-1.5">
            <span>Shortcut:</span>
            <kbd className="px-1.5 py-0.5 bg-white/10 text-foreground font-bold">⌘↵</kbd>
          </div>
        )}

        <div className="flex items-center gap-2 ml-auto">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="rounded-none text-xs font-mono uppercase h-9 px-3.5 border-white/15 hover:bg-white/5 cursor-pointer text-muted-foreground hover:text-foreground"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="rounded-none text-xs font-mono uppercase h-9 px-4 bg-accent text-background hover:bg-accent/90 font-bold cursor-pointer shadow-[0_0_15px_rgba(225,244,243,0.15)] flex items-center gap-1.5"
          >
            {isSaving ? (
              <span>Saving...</span>
            ) : isCreateMode ? (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Add Step</span>
              </>
            ) : (
              <span>Save Changes</span>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
