import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  X,
  Sparkles,
  Check,
  ArrowRight,
  Layers,
  Database,
  Globe,
  Terminal,
} from "lucide-react";
import { useWorkflowStore } from "@/store/useAppStore";
import {
  useSettingsStore,
  type StoredTemplate,
  type TemplateIconKey,
} from "@/store/useSettingsStore";
import { toast } from "@/components/common/Toast";
import { useQueryClient } from "@tanstack/react-query";

const TEMPLATE_ICONS: Record<TemplateIconKey, typeof Layers> = {
  globe: Globe,
  database: Database,
  layers: Layers,
  terminal: Terminal,
};

export default function StarterTemplatesModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { setWorkflowName, addRecentWorkflow } = useWorkflowStore();
  const templates = useSettingsStore((s) => s.templates);
  const [selectedId, setSelectedId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);

  const selectedTemplate: StoredTemplate | undefined =
    templates.find((t) => t.id === selectedId) || templates[0];

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLoad = async (tmpl: StoredTemplate) => {
    try {
      setIsLoading(true);
      const res = await window.api.importYaml(tmpl.yaml);
      if (res && res.ok) {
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
        toast.success(`Template "${tmpl.name}" loaded successfully`);
        onClose();
        navigate("/tasks");
      } else {
        toast.error("Failed to parse template YAML");
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to load template");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 font-sans animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Workflow Templates"
    >
      <div
        className="w-full max-w-4xl bg-card border border-white/10 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
        style={{ borderRadius: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-background/50">
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-accent/10 border border-accent/20 text-accent">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Workflow Templates
              </h2>
              <p className="text-xs text-muted-foreground">
                Jumpstart a workflow with ready-to-run task stacks
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates modal"
            className="p-1 text-muted-foreground hover:text-foreground hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-hidden">
          <div className="md:col-span-5 border-r border-white/10 p-4 space-y-2.5 overflow-y-auto bg-background/20">
            {templates.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-muted-foreground">
                No templates saved. Add one in Settings.
              </div>
            ) : (
              templates.map((tmpl) => {
                const Icon = TEMPLATE_ICONS[tmpl.iconKey] || Layers;
                const isSelected = selectedTemplate?.id === tmpl.id;
                return (
                  <div
                    key={tmpl.id}
                    onClick={() => setSelectedId(tmpl.id)}
                    className={`p-3.5 border cursor-pointer transition-colors ${
                      isSelected
                        ? "border-accent bg-accent/10 shadow-[0_0_15px_rgba(225,244,243,0.1)]"
                        : "border-white/5 hover:border-white/20 bg-card/40"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <Badge
                        variant="outline"
                        className="text-[9px] font-mono uppercase tracking-wider py-0 px-1.5 border-white/15 text-muted-foreground rounded-none"
                      >
                        {tmpl.category}
                      </Badge>
                      <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
                        {tmpl.taskCount} {tmpl.taskCount === 1 ? "task" : "tasks"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 mb-1">
                      <Icon
                        className={`w-4 h-4 ${isSelected ? "text-accent" : "text-muted-foreground"}`}
                      />
                      <h3 className="text-xs font-bold text-foreground truncate">
                        {tmpl.name}
                      </h3>
                    </div>
                    <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                      {tmpl.description}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          <div className="md:col-span-7 p-6 flex flex-col justify-between overflow-y-auto bg-card">
            {selectedTemplate ? (
              <>
                <div className="space-y-4">
                  <div>
                    <Badge
                      variant="outline"
                      className="mb-2 text-[10px] font-mono uppercase text-accent border-accent/30 bg-accent/5 rounded-none"
                    >
                      {selectedTemplate.category}
                    </Badge>
                    <h3 className="text-base font-bold text-foreground">
                      {selectedTemplate.name}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      {selectedTemplate.description}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground font-bold">
                      Included Tasks & Checks:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {selectedTemplate.highlights.map((h, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-2 text-xs text-foreground/80 bg-white/[0.02] border border-white/5 px-2.5 py-1.5 font-mono"
                        >
                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="truncate">{h}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground font-bold">
                      YAML Preview:
                    </span>
                    <pre className="p-3 bg-black/60 border border-white/10 text-[10px] font-mono text-emerald-400/90 overflow-x-auto max-h-48 leading-relaxed">
                      <code>{selectedTemplate.yaml.trim()}</code>
                    </pre>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10 mt-6">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onClose}
                    className="rounded-none text-xs font-mono uppercase border-white/15 cursor-pointer"
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    disabled={isLoading}
                    onClick={() => handleLoad(selectedTemplate)}
                    className="rounded-none bg-accent text-background hover:bg-accent/90 text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer"
                  >
                    <span>{isLoading ? "Loading..." : "Load Template"}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs font-mono text-muted-foreground">
                Add a template in Settings to get started.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
