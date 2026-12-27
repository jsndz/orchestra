import fs from "fs";
import path from "path";
import stripAnsi from "strip-ansi";
import { Task } from "../types.js";
import { EventBus } from "../events/bus.js";

export class TaskLogger {
  private logBuffers = new Map<string, string>();

  public attach(
    bus: EventBus,
    getTask: (workflowId: string, taskId: string) => Task | undefined,
  ): () => void {
    const offOutput = bus.on("task:output", ({ workflowId, taskId, data }) => {
      const task = getTask(workflowId, taskId);
      if (!task) return;
      this.writeLogToFile(task, data);
      this.processLogChunk(task, data, (line, rule) => {
        bus.emit("task:log", {
          taskId: task.id,
          message: line,
          ts: Date.now(),
          ...(rule && {
            color: rule.color,
            ruleId: rule.id,
            label: rule.label,
          }),
        });
      });
    });

    const offAttempt = bus.on(
      "task:attempt_started",
      ({ workflowId, taskId, attempt }) => {
        if (attempt === 1) {
          const task = getTask(workflowId, taskId);
          if (task) this.resetLogFile(task);
        }
      },
    );

    return () => {
      offOutput();
      offAttempt();
    };
  }

  public resetLogFile(task: Task) {
    try {
      const logDir = path.join(task.cwd, ".orchestra-logs");
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
      }
      const logFile = path.join(logDir, `${task.name}.log`);
      fs.writeFileSync(logFile, "");
    } catch (e) {
      console.error("Failed to reset task log file", e);
    }
  }

  public writeLogToFile(task: Task, data: string) {
    try {
      const cleanData = stripAnsi(data);
      if (!cleanData) return;
      const logDir = path.join(task.cwd, ".orchestra-logs");
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
      }
      const logFile = path.join(logDir, `${task.name}.log`);
      fs.appendFileSync(logFile, cleanData);
    } catch (e) {
      console.error("Failed to write task log to file", e);
    }
  }

  public processLogChunk(
    task: Task,
    chunk: string,
    onLineMatch: (line: string, rule?: any) => void
  ) {
    const cleaned = stripAnsi(chunk).replace(/\r/g, "");
    const prev = this.logBuffers.get(task.id) || "";
    const combined = prev + cleaned;
    const lines = combined.split("\n");

    this.logBuffers.set(task.id, lines.pop() || "");

    const rules = task.logRules?.filter((r) => r.enabled) ?? [];
    const noiseRegex = /^[⠙⠹⠸⠼⠴⠦⠧⠇⠏⠋]+$/;

    for (const line of lines) {
      const cleanLine = line.trim();
      if (!cleanLine || noiseRegex.test(cleanLine)) continue;

      if (rules.length === 0) {
        onLineMatch(cleanLine);
        continue;
      }

      let matched = false;
      for (const rule of rules) {
        if (this.matchRule(cleanLine, rule)) {
          onLineMatch(cleanLine, rule);
          matched = true;
          break;
        }
      }

      if (!matched) {
        onLineMatch(cleanLine);
      }
    }
  }

  private matchRule(line: string, rule: any): boolean {
    if (rule.isRegex) {
      const regex = rule.match instanceof RegExp ? rule.match : new RegExp(rule.match);
      return regex.test(line);
    }
    return line.includes(String(rule.match));
  }

  public getTaskLogs(task: Task, limitLines?: number): string {
    try {
      const logFile = path.join(task.cwd, ".orchestra-logs", `${task.name}.log`);
      if (!fs.existsSync(logFile)) return "";
      const content = fs.readFileSync(logFile, "utf8");
      if (!limitLines || limitLines <= 0) return content;
      const lines = content.trimEnd().split("\n");
      return lines.slice(-limitLines).join("\n");
    } catch (e) {
      console.error("Failed to read task logs", e);
      return "";
    }
  }
}

