import { useState } from "react";
import {
  Settings,
  Trash2,
  Plus,
  RotateCcw,
  Layers,
  Sparkles,
  Server,
  Briefcase,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  useSettingsStore,
  type PresetIconKey,
  type TemplateIconKey,
} from "@/store/useSettingsStore";
import { ReadyWhen } from "@/types";
import { toast } from "@/components/common/Toast";

type SettingsTab = "presets" | "templates";

export default function SettingsPage() {
  const [tab, setTab] = useState<SettingsTab>("presets");

  const presets = useSettingsStore((s) => s.presets);
  const templates = useSettingsStore((s) => s.templates);
  const addPreset = useSettingsStore((s) => s.addPreset);
  const deletePreset = useSettingsStore((s) => s.deletePreset);
  const resetPresets = useSettingsStore((s) => s.resetPresets);
  const addTemplate = useSettingsStore((s) => s.addTemplate);
  const deleteTemplate = useSettingsStore((s) => s.deleteTemplate);
  const resetTemplates = useSettingsStore((s) => s.resetTemplates);

  const [presetLabel, setPresetLabel] = useState("");
  const [presetDesc, setPresetDesc] = useState("");
  const [presetDefaultName, setPresetDefaultName] = useState("");
  const [presetType, setPresetType] = useState<"job" | "service">("service");
  const [presetCommand, setPresetCommand] = useState("");
  const [presetReadyKind, setPresetReadyKind] = useState<
    "exit" | "port" | "http" | "log"
  >("exit");
  const [presetPort, setPresetPort] = useState("3000");
  const [presetUrl, setPresetUrl] = useState("http://localhost:3000");
  const [presetMatch, setPresetMatch] = useState("ready");
  const [presetWatch, setPresetWatch] = useState(false);

  const [tmplName, setTmplName] = useState("");
  const [tmplCategory, setTmplCategory] = useState("Custom");
  const [tmplDesc, setTmplDesc] = useState("");
  const [tmplYaml, setTmplYaml] = useState(`version: 1
name: custom_workflow
tasks:
  app:
    folder: .
    command: npm run dev
    type: service
    ready:
      kind: port
      port: 3000
`);

  const handleAddPreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetLabel.trim() || !presetCommand.trim()) {
      toast.error("Preset label and command are required");
      return;
    }

    let ready: ReadyWhen = { kind: "exit" };
    if (presetReadyKind === "port") {
      ready = { kind: "port", port: Number(presetPort) || 3000 };
    } else if (presetReadyKind === "http") {
      ready = { kind: "http", url: presetUrl.trim() || "http://localhost:3000" };
    } else if (presetReadyKind === "log") {
      ready = { kind: "log", match: presetMatch.trim() || "ready", isRegex: false };
    }

    const iconKey: PresetIconKey = presetType === "service" ? "server" : "hammer";

    addPreset({
      label: presetLabel.trim(),
      description: presetDesc.trim() || presetCommand.trim(),
      iconKey,
      defaultName:
        presetDefaultName.trim() ||
        presetLabel.trim().toLowerCase().replace(/\s+/g, "-"),
      type: presetType,
      command: presetCommand.trim(),
      ready,
      onwatch: presetWatch,
    });

    setPresetLabel("");
    setPresetDesc("");
    setPresetDefaultName("");
    setPresetCommand("");
    setPresetReadyKind("exit");
    setPresetWatch(false);
    toast.success("Task preset added");
  };

  const handleAddTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tmplName.trim() || !tmplYaml.trim()) {
      toast.error("Template name and YAML are required");
      return;
    }

    const taskMatches = tmplYaml.match(/^\s{2}[a-zA-Z0-9_-]+:/gm);
    const taskCount = Math.max(1, taskMatches ? taskMatches.length : 1);
    const iconKey: TemplateIconKey = "layers";

    addTemplate({
      name: tmplName.trim(),
      category: tmplCategory.trim() || "Custom",
      description: tmplDesc.trim() || "Custom workflow template",
      taskCount,
      iconKey,
      yaml: tmplYaml,
      highlights: [`${taskCount} ${taskCount === 1 ? "task" : "tasks"}`],
    });

    setTmplName("");
    setTmplDesc("");
    toast.success("Workflow template added");
  };

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-background">
      <div className="h-10 bg-card/60 border-b border-white/10 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center h-full font-mono text-[10px] gap-1">
          <div className="flex items-center gap-2 pr-4 mr-2 border-r border-white/10 text-foreground font-bold uppercase tracking-wider">
            <Settings className="w-3.5 h-3.5 text-accent" />
            <span>Settings</span>
          </div>

          <button
            type="button"
            onClick={() => setTab("presets")}
            className={`h-full px-3 flex items-center gap-1.5 border-b-2 uppercase font-bold tracking-wider transition-colors cursor-pointer ${
              tab === "presets"
                ? "border-accent text-accent"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Task Presets ({presets.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("templates")}
            className={`h-full px-3 flex items-center gap-1.5 border-b-2 uppercase font-bold tracking-wider transition-colors cursor-pointer ${
              tab === "templates"
                ? "border-accent text-accent"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Templates ({templates.length})</span>
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-6">
        {tab === "presets" ? (
          <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddPreset}
              className="lg:col-span-5 bg-card/60 border border-white/10 p-5 space-y-4 h-fit"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">
                  Add Task Preset
                </h2>
                <Plus className="w-4 h-4 text-accent" />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                  Label *
                </Label>
                <Input
                  value={presetLabel}
                  onChange={(e) => setPresetLabel(e.target.value)}
                  placeholder="e.g. Go API"
                  className="bg-background border-white/15 rounded-none font-mono text-xs h-8"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                    Default Task Name
                  </Label>
                  <Input
                    value={presetDefaultName}
                    onChange={(e) => setPresetDefaultName(e.target.value)}
                    placeholder="go-api"
                    className="bg-background border-white/15 rounded-none font-mono text-xs h-8"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                    Type
                  </Label>
                  <select
                    value={presetType}
                    onChange={(e) => setPresetType(e.target.value as "job" | "service")}
                    className="w-full h-8 px-2 bg-background border border-white/15 font-mono text-xs text-foreground outline-none"
                  >
                    <option value="service">service</option>
                    <option value="job">job</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                  Command *
                </Label>
                <Input
                  value={presetCommand}
                  onChange={(e) => setPresetCommand(e.target.value)}
                  placeholder="go run ./cmd/server"
                  className="bg-background border-white/15 rounded-none font-mono text-xs h-8"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                  Description
                </Label>
                <Input
                  value={presetDesc}
                  onChange={(e) => setPresetDesc(e.target.value)}
                  placeholder="Short description shown on preset card"
                  className="bg-background border-white/15 rounded-none font-mono text-xs h-8"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                    Ready Check
                  </Label>
                  <select
                    value={presetReadyKind}
                    onChange={(e) =>
                      setPresetReadyKind(
                        e.target.value as "exit" | "port" | "http" | "log",
                      )
                    }
                    className="w-full h-8 px-2 bg-background border border-white/15 font-mono text-xs text-foreground outline-none"
                  >
                    <option value="exit">exit</option>
                    <option value="port">port</option>
                    <option value="http">http</option>
                    <option value="log">log</option>
                  </select>
                </div>

                {presetReadyKind === "port" && (
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                      Port
                    </Label>
                    <Input
                      type="number"
                      value={presetPort}
                      onChange={(e) => setPresetPort(e.target.value)}
                      className="bg-background border-white/15 rounded-none font-mono text-xs h-8 tabular-nums"
                    />
                  </div>
                )}

                {presetReadyKind === "http" && (
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                      URL
                    </Label>
                    <Input
                      value={presetUrl}
                      onChange={(e) => setPresetUrl(e.target.value)}
                      className="bg-background border-white/15 rounded-none font-mono text-xs h-8"
                    />
                  </div>
                )}

                {presetReadyKind === "log" && (
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                      Log Match
                    </Label>
                    <Input
                      value={presetMatch}
                      onChange={(e) => setPresetMatch(e.target.value)}
                      className="bg-background border-white/15 rounded-none font-mono text-xs h-8"
                    />
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={presetWatch}
                  onChange={(e) => setPresetWatch(e.target.checked)}
                  className="accent-accent"
                />
                <span>Enable watch mode</span>
              </label>

              <Button
                type="submit"
                size="sm"
                className="w-full h-8 rounded-none bg-accent text-background hover:bg-accent/90 font-mono text-[10px] font-bold uppercase tracking-wider cursor-pointer active:scale-[0.98] transition-[transform,background-color]"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                <span>Add Preset</span>
              </Button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">
                  Saved Presets ({presets.length})
                </h2>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    resetPresets();
                    toast.info("Presets restored to built-in list");
                  }}
                  className="h-7 rounded-none border-white/15 font-mono text-[10px] uppercase cursor-pointer flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restore</span>
                </Button>
              </div>

              <div className="bg-card/50 border border-white/10 divide-y divide-white/5">
                {presets.length === 0 ? (
                  <div className="p-8 text-center text-xs font-mono text-muted-foreground">
                    No task presets configured.
                  </div>
                ) : (
                  presets.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.02]"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="p-1.5 bg-background border border-white/10 text-accent shrink-0 mt-0.5">
                          {p.type === "service" ? (
                            <Server className="w-3.5 h-3.5" />
                          ) : (
                            <Briefcase className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold text-foreground truncate">
                              {p.label}
                            </span>
                            <Badge
                              variant="outline"
                              className="text-[9px] py-0 px-1.5 h-4 border-white/15 font-mono uppercase rounded-none"
                            >
                              {p.type}
                            </Badge>
                          </div>
                          <p className="text-[11px] font-mono text-accent/80 truncate mt-0.5">
                            {p.command}
                          </p>
                          <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                            {p.description}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          deletePreset(p.id);
                          toast.info(`Deleted preset "${p.label}"`);
                        }}
                        aria-label={`Delete preset ${p.label}`}
                        className="p-1.5 text-muted-foreground hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddTemplate}
              className="lg:col-span-5 bg-card/60 border border-white/10 p-5 space-y-4 h-fit"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">
                  Add Workflow Template
                </h2>
                <Plus className="w-4 h-4 text-accent" />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                  Template Name *
                </Label>
                <Input
                  value={tmplName}
                  onChange={(e) => setTmplName(e.target.value)}
                  placeholder="e.g. Go + Postgres API"
                  className="bg-background border-white/15 rounded-none font-mono text-xs h-8"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                  Category
                </Label>
                <Input
                  value={tmplCategory}
                  onChange={(e) => setTmplCategory(e.target.value)}
                  placeholder="Backend"
                  className="bg-background border-white/15 rounded-none font-mono text-xs h-8"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                  Description
                </Label>
                <Input
                  value={tmplDesc}
                  onChange={(e) => setTmplDesc(e.target.value)}
                  placeholder="What tasks does this template launch?"
                  className="bg-background border-white/15 rounded-none font-mono text-xs h-8"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[10px] font-mono uppercase text-muted-foreground">
                  YAML *
                </Label>
                <Textarea
                  value={tmplYaml}
                  onChange={(e) => setTmplYaml(e.target.value)}
                  rows={10}
                  className="bg-black/60 border-white/15 rounded-none font-mono text-[11px] text-emerald-400/90 leading-relaxed resize-y"
                />
              </div>

              <Button
                type="submit"
                size="sm"
                className="w-full h-8 rounded-none bg-accent text-background hover:bg-accent/90 font-mono text-[10px] font-bold uppercase tracking-wider cursor-pointer active:scale-[0.98] transition-[transform,background-color]"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                <span>Add Template</span>
              </Button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">
                  Saved Templates ({templates.length})
                </h2>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    resetTemplates();
                    toast.info("Templates restored to built-in list");
                  }}
                  className="h-7 rounded-none border-white/15 font-mono text-[10px] uppercase cursor-pointer flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restore</span>
                </Button>
              </div>

              <div className="bg-card/50 border border-white/10 divide-y divide-white/5">
                {templates.length === 0 ? (
                  <div className="p-8 text-center text-xs font-mono text-muted-foreground">
                    No templates configured.
                  </div>
                ) : (
                  templates.map((t) => (
                    <div
                      key={t.id}
                      className="p-3.5 flex items-start justify-between gap-3 hover:bg-white/[0.02]"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold text-foreground truncate">
                            {t.name}
                          </span>
                          <Badge
                            variant="outline"
                            className="text-[9px] py-0 px-1.5 h-4 border-white/15 font-mono uppercase rounded-none"
                          >
                            {t.category}
                          </Badge>
                          <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
                            {t.taskCount} {t.taskCount === 1 ? "task" : "tasks"}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground line-clamp-2">
                          {t.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          deleteTemplate(t.id);
                          toast.info(`Deleted template "${t.name}"`);
                        }}
                        aria-label={`Delete template ${t.name}`}
                        className="p-1.5 text-muted-foreground hover:text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
