import { useEffect, useState } from "react";
import { Terminal, Columns, FileText, Layers, FileCode } from "lucide-react";
import { TerminalPage } from "@/components/execution/TerminalView";
import LogPage from "@/components/execution/GraphView";
import UnifiedLogView from "@/components/execution/UnifiedLogView";
import SplitExecView from "@/components/execution/SplitExecView";
import { downloadYaml } from "@/api/tasks";
import { useWorkflowStore } from "@/store/useAppStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ViewMode = "terminal" | "split" | "unified" | "graph";

const VIEW_TABS: Array<{ id: ViewMode; label: string; icon: typeof Terminal }> = [
  { id: "terminal", label: "Terminal", icon: Terminal },
  { id: "split", label: "Split", icon: Columns },
  { id: "unified", label: "Unified", icon: FileText },
  { id: "graph", label: "Flow", icon: Layers },
];

export default function ExecutionDashboard() {
  const [view, setView] = useState<ViewMode>("split");
  const workflowName = useWorkflowStore((s) => s.workflowName);
  const setWorkflowName = useWorkflowStore((s) => s.setWorkflowName);

  const [showYamlModal, setShowYamlModal] = useState(false);
  const [tempName, setTempName] = useState(workflowName || "");

  const triggerYamlDownload = async (name: string) => {
    const res = await downloadYaml(name);
    const blob = new Blob([res], { type: "text/yaml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}.yaml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    if (!showYamlModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowYamlModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showYamlModal]);

  const handleExportYaml = async () => {
    if (!workflowName || workflowName === "temp-workflow") {
      setTempName(workflowName === "temp-workflow" ? "" : workflowName);
      setShowYamlModal(true);
      return;
    }
    await triggerYamlDownload(workflowName);
  };

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-background">
      <div className="h-9 bg-card/50 border-b border-white/10 px-3 flex items-center justify-between shrink-0 select-none">
        <div className="flex items-center h-full font-mono text-[10px] gap-0.5">
          {VIEW_TABS.map((t) => {
            const Icon = t.icon;
            const active = view === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setView(t.id)}
                className={`h-full px-3 flex items-center gap-1.5 uppercase tracking-wider font-bold border-b-2 transition-colors cursor-pointer ${
                  active
                    ? "border-accent text-accent bg-accent/5"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-white/[0.03]"
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={handleExportYaml}
          className="h-7 rounded-none font-mono text-[10px] uppercase text-muted-foreground hover:text-accent px-2 flex items-center gap-1 cursor-pointer"
        >
          <FileCode className="w-3 h-3" />
          <span>Export YAML</span>
        </Button>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden relative">
        {view === "terminal" && <TerminalPage />}
        {view === "split" && <SplitExecView />}
        {view === "unified" && <UnifiedLogView />}
        {view === "graph" && <LogPage />}
      </div>

      {showYamlModal && (
        <div
          className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => setShowYamlModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-yaml-title"
        >
          <div
            className="bg-card p-6 border border-white/15 w-96 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="export-yaml-title"
              className="text-xs font-mono font-bold uppercase tracking-wider text-foreground"
            >
              Name Workflow for Export
            </h3>
            <Input
              autoFocus
              value={tempName}
              onChange={(e) => setTempName(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === "Enter" && tempName.trim()) {
                  const cleanName = tempName.trim();
                  setWorkflowName(cleanName);
                  await triggerYamlDownload(cleanName);
                  setShowYamlModal(false);
                }
              }}
              placeholder="e.g. backend-dev-flow"
              className="w-full bg-background border-white/15 rounded-none font-mono text-xs"
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowYamlModal(false)}
                className="rounded-none text-xs font-mono uppercase cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={!tempName.trim()}
                className="bg-accent text-background rounded-none text-xs font-mono font-bold uppercase cursor-pointer"
                onClick={async () => {
                  const cleanName = tempName.trim();
                  if (!cleanName) return;
                  setWorkflowName(cleanName);
                  await triggerYamlDownload(cleanName);
                  setShowYamlModal(false);
                }}
              >
                Export
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
