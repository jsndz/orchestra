import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { X, Sparkles, Check, ArrowRight, Layers, Database, Globe } from "lucide-react";
import { useWorkflowStore } from "@/store/useAppStore";
import { toast } from "@/components/common/Toast";
import { useQueryClient } from "@tanstack/react-query";

export interface TemplateDefinition {
  id: string;
  name: string;
  category: string;
  description: string;
  taskCount: number;
  icon: typeof Layers;
  yaml: string;
  highlights: string[];
}

export const STARTER_TEMPLATES: TemplateDefinition[] = [
  {
    id: "nextjs-prisma-pg",
    name: "Next.js 14 + Prisma + PostgreSQL",
    category: "Fullstack Web",
    description: "Database service on port 5432, automated schema migration job, and Next.js frontend dev server with HTTP health check.",
    taskCount: 3,
    icon: Globe,
    highlights: ["Service: Postgres :5432", "Job: Prisma Migrate (Exit 0)", "Service: Next.js dev :3000"],
    yaml: `version: 1
name: NextJS_Prisma_PostgreSQL
tasks:
  postgres:
    folder: .
    command: docker run -p 5432:5432 -e POSTGRES_PASSWORD=secret postgres:16
    type: service
    ready:
      kind: port
      port: 5432
  prisma_migrate:
    folder: .
    command: npx prisma db push
    type: job
    dependsOn:
      - postgres
    ready:
      kind: exit
  nextjs_dev:
    folder: .
    command: npm run dev
    type: service
    dependsOn:
      - prisma_migrate
    ready:
      kind: http
      url: http://localhost:3000
`
  },
  {
    id: "django-celery-redis",
    name: "Django + Celery Worker + Redis",
    category: "Python Backend",
    description: "Redis broker on 6379, automated Django database migrations, async Celery worker daemon, and Django HTTP server.",
    taskCount: 4,
    icon: Database,
    highlights: ["Service: Redis :6379", "Job: Django Migrate", "Service: Celery Worker", "Service: Django :8000"],
    yaml: `version: 1
name: Django_Celery_Redis
tasks:
  redis:
    folder: .
    command: docker run -p 6379:6379 redis:7-alpine
    type: service
    ready:
      kind: port
      port: 6379
  django_migrate:
    folder: .
    command: python manage.py migrate
    type: job
    ready:
      kind: exit
  celery_worker:
    folder: .
    command: celery -A app worker -l info
    type: service
    dependsOn:
      - redis
      - django_migrate
    ready:
      kind: log
      match: "celery@localhost ready"
  django_server:
    folder: .
    command: python manage.py runserver 8000
    type: service
    dependsOn:
      - django_migrate
    ready:
      kind: http
      url: http://localhost:8000/admin/
`
  },
  {
    id: "turborepo-monorepo",
    name: "Turborepo Microservices Monorepo",
    category: "Monorepo Pipeline",
    description: "Full monorepo pipeline: install workspace dependencies, parallel package build, backend Express API, and Vite web client.",
    taskCount: 4,
    icon: Layers,
    highlights: ["Job: npm install", "Job: Turbo Package Build", "Service: Express API :4000", "Service: Vite App :3000"],
    yaml: `version: 1
name: Turborepo_Monorepo
tasks:
  install_deps:
    folder: .
    command: npm install
    type: job
    ready:
      kind: exit
  build_packages:
    folder: .
    command: npx turbo run build --filter="./packages/*"
    type: job
    dependsOn:
      - install_deps
    ready:
      kind: exit
  api_service:
    folder: apps/api
    command: npm run dev
    type: service
    dependsOn:
      - build_packages
    ready:
      kind: port
      port: 4000
  web_client:
    folder: apps/web
    command: npm run dev
    type: service
    dependsOn:
      - api_service
    ready:
      kind: http
      url: http://localhost:3000
`
  }
];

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
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateDefinition>(STARTER_TEMPLATES[0]);
  const [isLoading, setIsLoading] = useState(false);

  if (!isOpen) return null;

  const handleLoad = async (tmpl: TemplateDefinition) => {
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 font-sans animate-in fade-in duration-150">
      <div 
        className="w-full max-w-4xl bg-card border border-white/10 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
        style={{ borderRadius: 0 }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-background/50">
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-accent/10 border border-accent/20 text-accent">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Starter Templates
              </h2>
              <p className="text-xs text-muted-foreground">
                Jumpstart a new workflow with ready-to-run stacks
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-muted-foreground hover:text-foreground hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body - Split Pane */}
        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-hidden">
          {/* Templates List */}
          <div className="md:col-span-5 border-r border-white/10 p-4 space-y-2.5 overflow-y-auto bg-background/20">
            {STARTER_TEMPLATES.map((tmpl) => {
              const Icon = tmpl.icon;
              const isSelected = selectedTemplate.id === tmpl.id;
              return (
                <div
                  key={tmpl.id}
                  onClick={() => setSelectedTemplate(tmpl)}
                  className={`p-3.5 border cursor-pointer transition-all ${
                    isSelected
                      ? "border-accent bg-accent/10 shadow-[0_0_15px_rgba(225,244,243,0.1)]"
                      : "border-white/5 hover:border-white/20 bg-card/40"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <Badge variant="outline" className="text-[9px] font-mono uppercase tracking-wider py-0 px-1.5 border-white/15 text-muted-foreground">
                      {tmpl.category}
                    </Badge>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {tmpl.taskCount} tasks
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 mb-1">
                    <Icon className={`w-4 h-4 ${isSelected ? "text-accent" : "text-muted-foreground"}`} />
                    <h3 className="text-xs font-bold text-foreground truncate">
                      {tmpl.name}
                    </h3>
                  </div>
                  <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                    {tmpl.description}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Template Detail & YAML Preview */}
          <div className="md:col-span-7 flex flex-col p-6 overflow-y-auto bg-card/30">
            <div className="space-y-4 flex-1">
              <div>
                <span className="text-[10px] font-mono tracking-widest uppercase text-accent font-bold">
                  {selectedTemplate.category}
                </span>
                <h3 className="text-lg font-black tracking-tight text-foreground mt-0.5">
                  {selectedTemplate.name}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {selectedTemplate.description}
                </p>
              </div>

              {/* Highlights */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/80 font-semibold">
                  Included Steps & Checks:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedTemplate.highlights.map((h, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-[11px] font-mono text-foreground/90 bg-white/[0.03] p-2 border border-white/5">
                      <Check className="w-3.5 h-3.5 text-accent shrink-0" />
                      <span className="truncate">{h}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* YAML Code Spec */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/80 font-semibold">
                    YAML Specification Preview:
                  </span>
                  <span className="text-[9px] font-mono text-muted-foreground">
                    .orchestra.yaml
                  </span>
                </div>
                <div className="bg-black/60 border border-white/10 p-3 font-mono text-[11px] text-emerald-400/90 max-h-52 overflow-auto leading-relaxed select-text">
                  <pre className="whitespace-pre">{selectedTemplate.yaml}</pre>
                </div>
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="pt-6 mt-4 border-t border-white/10 flex items-center justify-between">
              <Button
                variant="outline"
                onClick={onClose}
                className="font-mono text-xs uppercase h-9 px-4 border-white/15 hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                onClick={() => handleLoad(selectedTemplate)}
                disabled={isLoading}
                className="bg-accent text-background hover:bg-accent/90 font-mono text-xs font-bold uppercase tracking-wider h-9 px-5 flex items-center gap-2 cursor-pointer shadow-[0_0_15px_rgba(225,244,243,0.15)]"
              >
                <span>{isLoading ? "Loading..." : "Use Template"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
