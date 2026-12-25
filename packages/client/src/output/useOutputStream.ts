import { useEffect } from "react";
import { useOutputStore } from "./useOutputStore";

/**
 * Subscribes the separate Output UI directly to the core watch stream
 * (`workflow:*` / `plan:*` / `task:*` events) and hydrates existing logs.
 */
export function useOutputStream() {
  useEffect(() => {
    const api = window.api;
    if (!api?.onWorkflowEvent) return;

    const store = useOutputStore.getState();
    const unsubs: Array<() => void> = [];

    api.subscribeWorkflows?.().catch(() => {});

    api.listWorkflows?.().then((list) => {
      for (const wf of list) {
        useOutputStore.getState().upsertWorkflow(wf.id, wf.name);
        api.getWorkflowLogs?.(wf.id).then((logs) => {
          if (logs && Object.keys(logs).length > 0) {
            useOutputStore.getState().hydrateLogs(wf.id, logs);
          }
        });
      }
    });

    unsubs.push(
      api.onWorkflowEvent("workflow:submitted", (e) => {
        store.upsertWorkflow(e.workflowId, e.workflow?.name);
      }),
      api.onWorkflowEvent("plan:ready", (e) => {
        store.setPlan(e.workflowId, e.plan);
      }),
      api.onWorkflowEvent("plan:failed", (e) => {
        store.setPlanFailed(e.workflowId, e.reason);
      }),
      api.onWorkflowEvent("workflow:started", (e) => {
        store.markStarted(e.workflowId, e.runId, e.plan);
      }),
      api.onWorkflowEvent("task:attempt_started", (e) => {
        store.markAttemptStarted(
          e.workflowId,
          e.taskId,
          e.taskName,
          e.attempt,
          e.maxAttempts,
        );
      }),
      api.onWorkflowEvent("task:output", (e) => {
        store.appendOutput(e);
      }),
      api.onWorkflowEvent("task:retrying", (e) => {
        store.markRetrying(e.workflowId, e.taskId, e.nextAttempt, e.reason);
      }),
      api.onWorkflowEvent("task:finished", (e) => {
        store.markTaskFinished(e);
      }),
      api.onWorkflowEvent("task:skipped", (e) => {
        store.markTaskSkipped(e.workflowId, e.taskId, e.reason);
      }),
      api.onWorkflowEvent("workflow:finished", (e) => {
        store.markWorkflowFinished(
          e.workflowId,
          e.runId,
          e.status,
          e.failedTaskIds,
          e.results,
        );
      }),
    );

    return () => {
      for (const off of unsubs) off();
    };
  }, []);
}
