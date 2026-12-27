import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Database,
  Globe,
  Layers,
  Settings,
  Sparkles,
  Terminal,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  useSettingsStore,
  type StoredTemplate,
  type TemplateIconKey,
} from "@/store/useSettingsStore";
import { useWorkflowStore } from "@/store/useAppStore";
import { toast } from "@/components/common/Toast";

const TEMPLATE_ICONS: Record<TemplateIconKey, typeof Layers> = {
  globe: Globe,
  database: Database,
  layers: Layers,
  terminal: Terminal,
};

export default function TemplatesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const templates = useSettingsStore((s) => s.templates);
  const setWorkflowName = useWorkflowStore((s) => s.setWorkflowName);
  const addRecentWorkflow = useWorkflowStore((s) => s.addRecentWorkflow);

  const [selectedId, setSelectedId] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const selected: StoredTemplate | undefined =
    templates.find((t) => t.id === selectedId) || templates[0];

  const handleLoad = async (tmpl: StoredTemplate) => {
    try {
      setLoading(true);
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
        toast.success(`Loaded template "${tmpl.name}"`);
        navigate("/tasks");
      } else {
        toast.error("Failed to parse template YAML");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to load template");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-background">
      <div className="h-10 bg-card/60 border-b border-white/10 px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase font-bold tracking-wider text-foreground">
          <Sparkles className="w-3.5 h-3.5 text-accent" />
          <span>Templates ({templates.length})</span>
        </div>

        <button
          type="button"
          onClick={() => navigate("/settings")}
          className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground hover:text-accent flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Settings className="w-3 h-3" />
          <span>Manage in Settings</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="md:col-span-5 border-r border-white/10 overflow-y-auto divide-y divide-white/10">
          {templates.length === 0 ? (
            <div className="p-8 text-center text-xs font-mono text-muted-foreground">
              No templates saved. Add one in Settings.
            </div>
          ) : (
            templates.map((tmpl) => {
              const Icon = TEMPLATE_ICONS[tmpl.iconKey] || Layers;
              const isSelected = selected?.id === tmpl.id;
              return (
                <button
                  key={tmpl.id}
                  type="button"
                  onClick={() => setSelectedId(tmpl.id)}
                  className={`w-full text-left px-6 py-4 transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-card border-l-2 border-accent"
                      : "hover:bg-white/[0.02] border-l-2 border-transparent"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? "text-accent" : "text-muted-foreground"
                        }`}
                      />
                      <span className="text-sm font-medium text-foreground truncate">
                        {tmpl.name}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground shrink-0 tabular-nums">
                      {tmpl.taskCount} {tmpl.taskCount === 1 ? "task" : "tasks"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2 pl-5.5">
                    {tmpl.description}
                  </p>
                </button>
              );
            })
          )}
        </div>

        <div className="md:col-span-7 overflow-y-auto p-8 flex flex-col justify-between">
          {selected ? (
            <div className="max-w-2xl space-y-6">
              <div className="space-y-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                  {selected.category}
                </span>
                <h1 className="text-xl font-semibold text-foreground">
                  {selected.name}
                </h1>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {selected.description}
                </p>
              </div>

              <div className="space-y-2">
                <h2 className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground font-bold">
                  YAML Specification
                </h2>
                <pre className="p-4 bg-black border border-white/10 text-[11px] font-mono text-foreground/90 overflow-x-auto leading-relaxed">
                  <code>{selected.yaml.trim()}</code>
                </pre>
              </div>

              <div className="pt-2">
                <Button
                  size="sm"
                  disabled={loading}
                  onClick={() => handleLoad(selected)}
                  className="h-9 px-5 rounded-none bg-accent text-background hover:bg-accent/90 font-mono text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer active:scale-[0.96] transition-[transform,background-color]"
                >
                  <span>{loading ? "Loading..." : "Use Template"}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs font-mono text-muted-foreground">
              Select a template to inspect its YAML.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
