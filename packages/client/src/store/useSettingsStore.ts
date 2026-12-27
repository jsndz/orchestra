import { create } from "zustand";
import { persist } from "zustand/middleware";
import { ReadyWhen } from "@/types";

export type PresetIconKey =
  | "rocket"
  | "server"
  | "database"
  | "hammer"
  | "flask"
  | "activity"
  | "terminal";

export interface StoredTaskPreset {
  id: string;
  label: string;
  description: string;
  iconKey: PresetIconKey;
  defaultName: string;
  type: "job" | "service";
  command: string;
  ready: ReadyWhen;
  onwatch: boolean;
}

export type TemplateIconKey = "globe" | "database" | "layers" | "terminal";

export interface StoredTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  taskCount: number;
  iconKey: TemplateIconKey;
  yaml: string;
  highlights: string[];
}

export const DEFAULT_TASK_PRESETS: StoredTaskPreset[] = [
  {
    id: "dev-server",
    label: "Dev Server",
    description: "Vite, Next.js (:3000)",
    iconKey: "rocket",
    defaultName: "web-dev",
    type: "service",
    command: "npm run dev",
    ready: { kind: "port", port: 3000 },
    onwatch: true,
  },
  {
    id: "api-backend",
    label: "API Server",
    description: "Express, FastAPI (:8000)",
    iconKey: "server",
    defaultName: "api-server",
    type: "service",
    command: "npm start",
    ready: { kind: "port", port: 8000 },
    onwatch: true,
  },
  {
    id: "db-migrate",
    label: "DB Migrate",
    description: "Prisma, Django, Alembic",
    iconKey: "database",
    defaultName: "db-migrate",
    type: "job",
    command: "npx prisma migrate dev",
    ready: { kind: "exit" },
    onwatch: false,
  },
  {
    id: "build",
    label: "Build",
    description: "Turbo, Vite, tsc",
    iconKey: "hammer",
    defaultName: "build-pkg",
    type: "job",
    command: "npm run build",
    ready: { kind: "exit" },
    onwatch: false,
  },
  {
    id: "test",
    label: "Test Suite",
    description: "Jest, Vitest, Pytest",
    iconKey: "flask",
    defaultName: "test-suite",
    type: "job",
    command: "npm test",
    ready: { kind: "exit" },
    onwatch: false,
  },
  {
    id: "worker",
    label: "Worker Daemon",
    description: "Celery, BullMQ",
    iconKey: "activity",
    defaultName: "queue-worker",
    type: "service",
    command: "celery -A tasks worker",
    ready: { kind: "log", match: "ready", isRegex: false },
    onwatch: true,
  },
];

export const DEFAULT_TEMPLATES: StoredTemplate[] = [
  {
    id: "nextjs-prisma-pg",
    name: "Next.js 14 + Prisma + PostgreSQL",
    category: "Fullstack Web",
    description:
      "Database service on port 5432, automated schema migration job, and Next.js frontend dev server with HTTP health check.",
    taskCount: 3,
    iconKey: "globe",
    highlights: [
      "Service: Postgres :5432",
      "Job: Prisma Migrate (Exit 0)",
      "Service: Next.js dev :3000",
    ],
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
`,
  },
  {
    id: "django-celery-redis",
    name: "Django + Celery Worker + Redis",
    category: "Python Backend",
    description:
      "Redis broker on 6379, automated Django database migrations, async Celery worker daemon, and Django HTTP server.",
    taskCount: 4,
    iconKey: "database",
    highlights: [
      "Service: Redis :6379",
      "Job: Django Migrate",
      "Service: Celery Worker",
      "Service: Django :8000",
    ],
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
`,
  },
  {
    id: "turborepo-monorepo",
    name: "Turborepo Microservices Monorepo",
    category: "Monorepo Pipeline",
    description:
      "Full monorepo pipeline: install workspace dependencies, parallel package build, backend Express API, and Vite web client.",
    taskCount: 4,
    iconKey: "layers",
    highlights: [
      "Job: npm install",
      "Job: Turbo Package Build",
      "Service: Express API :4000",
      "Service: Vite App :3000",
    ],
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
    command: npx turbo run build
    type: job
    dependsOn:
      - install_deps
    ready:
      kind: exit
  api_service:
    folder: ./apps/api
    command: npm run dev
    type: service
    dependsOn:
      - build_packages
    ready:
      kind: port
      port: 4000
  web_app:
    folder: ./apps/web
    command: npm run dev
    type: service
    dependsOn:
      - build_packages
      - api_service
    ready:
      kind: http
      url: http://localhost:3000
`,
  },
];

interface SettingsState {
  presets: StoredTaskPreset[];
  templates: StoredTemplate[];
  addPreset: (preset: Omit<StoredTaskPreset, "id">) => void;
  deletePreset: (id: string) => void;
  resetPresets: () => void;
  addTemplate: (template: Omit<StoredTemplate, "id">) => void;
  deleteTemplate: (id: string) => void;
  resetTemplates: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      presets: DEFAULT_TASK_PRESETS,
      templates: DEFAULT_TEMPLATES,
      addPreset: (preset) =>
        set((state) => ({
          presets: [
            ...state.presets,
            {
              ...preset,
              id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            },
          ],
        })),
      deletePreset: (id) =>
        set((state) => ({
          presets: state.presets.filter((p) => p.id !== id),
        })),
      resetPresets: () => set({ presets: DEFAULT_TASK_PRESETS }),
      addTemplate: (template) =>
        set((state) => ({
          templates: [
            ...state.templates,
            {
              ...template,
              id: `tmpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            },
          ],
        })),
      deleteTemplate: (id) =>
        set((state) => ({
          templates: state.templates.filter((t) => t.id !== id),
        })),
      resetTemplates: () => set({ templates: DEFAULT_TEMPLATES }),
    }),
    {
      name: "orchestra-settings-v1",
      version: 1,
    },
  ),
);
