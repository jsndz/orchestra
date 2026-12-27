import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FolderOpen, PlusCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWorkflowStore } from "@/store/useAppStore";
import { toast } from "@/components/common/Toast";

interface CreateWorkflowModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function CreateWorkflowModal({
  isOpen,
  onClose,
}: CreateWorkflowModalProps) {
  const navigate = useNavigate();
  const setWorkflowName = useWorkflowStore((s) => s.setWorkflowName);
  const setWorkflowFolder = useWorkflowStore((s) => s.setWorkflowFolder);
  const addRecentWorkflow = useWorkflowStore((s) => s.addRecentWorkflow);

  const [name, setName] = useState("");
  const [folder, setFolder] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setName("");
    setFolder(localStorage.getItem("workspaceDir") || "");
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleBrowseFolder = async () => {
    if (!window.api?.selectFolder) return;
    const dir = await window.api.selectFolder();
    if (dir) setFolder(dir);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      toast.error("Workflow name is required");
      return;
    }
    const cleanFolder = folder.trim();
    setWorkflowName(cleanName);
    setWorkflowFolder(cleanFolder);

    const fileName =
      cleanName.endsWith(".yaml") || cleanName.endsWith(".yml")
        ? cleanName
        : `${cleanName}.yaml`;
    const entry = {
      name: fileName,
      path: cleanFolder ? `${cleanFolder}/${fileName}` : `./${fileName}`,
      taskCount: 0,
      status: "idle" as const,
      lastRun: "Just now",
    };
    addRecentWorkflow(entry);
    if (window.api?.addRecentWorkflow) {
      window.api.addRecentWorkflow(entry).catch(console.error);
    }

    toast.success(`Created workflow "${cleanName}"`);
    onClose();
    navigate("/tasks");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-workflow-title"
    >
      <form
        onSubmit={handleCreate}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-card border border-white/15 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-background/60">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 bg-accent/10 border border-accent/25 text-accent">
              <PlusCircle className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="create-workflow-title"
                className="text-xs font-mono font-black tracking-widest uppercase text-foreground"
              >
                Create Workflow
              </h2>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Tasks inherit this folder automatically.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close create workflow modal"
            className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <Label
              htmlFor="new-workflow-name"
              className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground"
            >
              Workflow Name *
            </Label>
            <Input
              id="new-workflow-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. local-dev-stack"
              className="bg-background border-white/15 rounded-none font-mono text-xs h-9"
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="new-workflow-folder"
              className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground"
            >
              Workflow Folder
            </Label>
            <div className="flex gap-2">
              <Input
                id="new-workflow-folder"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                placeholder="/path/to/project"
                className="bg-background border-white/15 rounded-none font-mono text-xs h-9 flex-1"
              />
              <Button
                type="button"
                variant="outline"
                onClick={handleBrowseFolder}
                className="h-9 rounded-none border-white/15 px-3 font-mono text-[10px] uppercase flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Browse</span>
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground/70 font-mono">
              Auto-filled as the cwd for every new task (overridable per task).
            </p>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-white/10 bg-background/50 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-8 rounded-none font-mono text-[10px] uppercase border-white/15 cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            className="h-8 rounded-none bg-accent text-background hover:bg-accent/90 font-mono text-[10px] font-bold uppercase tracking-wider px-4 cursor-pointer active:scale-[0.96] transition-[transform,background-color]"
          >
            Create Workflow
          </Button>
        </div>
      </form>
    </div>
  );
}
