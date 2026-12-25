import {
  Rocket,
  Server,
  Database,
  Hammer,
  FlaskConical,
  Activity,
} from "lucide-react";
import { ReadyWhen } from "@/types";

export interface StepPreset {
  id: string;
  label: string;
  description: string;
  icon: typeof Rocket;
  defaultName: string;
  type: "job" | "service";
  command: string;
  ready: ReadyWhen;
  onwatch: boolean;
}

export const STEP_PRESETS: StepPreset[] = [
  {
    id: "dev-server",
    label: "Dev Server",
    description: "Vite, Next.js (:3000)",
    icon: Rocket,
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
    icon: Server,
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
    icon: Database,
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
    icon: Hammer,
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
    icon: FlaskConical,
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
    icon: Activity,
    defaultName: "queue-worker",
    type: "service",
    command: "celery -A tasks worker",
    ready: { kind: "log", match: "ready", isRegex: false },
    onwatch: true,
  },
];
