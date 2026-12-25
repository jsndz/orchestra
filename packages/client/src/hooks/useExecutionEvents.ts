import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useExecutionStore, GlobalRunState } from "@/store/useExecutionStore";
import { useLogStore } from "@/store/useLogStore";
import { useResourceStore } from "@/store/useResourceStore";
import { useTerminalStore } from "@/store/useTerminalStore";
import { TaskStatus } from "@/types";

/**
 * Single centralized subscription hook for all Electron execution events.
 * Mounted once at the AppShell level so switching views never drops streams,
 * leaks listeners, or kills running processes.
 */
export function useExecutionEvents() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const api = window.api;
    if (!api) return;

    const unsubscribers: Array<() => void> = [];

    if (api.onGlobalStateChange) {
      unsubscribers.push(
        api.onGlobalStateChange((state: GlobalRunState) => {
          useExecutionStore.getState().setGlobalState(state);
        }),
      );
    }

    if (api.onTaskStateChange) {
      unsubscribers.push(
        api.onTaskStateChange(
          (payload: { id?: string; taskId?: string; status?: TaskStatus; reason?: string; failureReason?: string }) => {
            const id = payload?.taskId ?? payload?.id;
            if (!id || !payload.status) return;
            useExecutionStore
              .getState()
              .setTaskState(id, payload.status, payload.reason ?? payload.failureReason);
            queryClient.invalidateQueries({ queryKey: ["tasks"] });
          },
        ),
      );
    }

    if (api.onTerminalCreated) {
      unsubscribers.push(
        api.onTerminalCreated((config: { terminalId: string; name: string }) => {
          if (!config?.terminalId) return;
          useTerminalStore.getState().createTerminal(config.terminalId, config.name);
        }),
      );
    }

    if (api.onTaskLog) {
      unsubscribers.push(
        api.onTaskLog((log) => {
          useLogStore.getState().addLog(log);
        }),
      );
    }

    if (api.onTaskResourcesUpdate) {
      unsubscribers.push(
        api.onTaskResourcesUpdate((data) => {
          useResourceStore.getState().setResources(data);
        }),
      );
    }

    if (api.startTaskResourcesStream) {
      api.startTaskResourcesStream().catch(() => {});
    }

    return () => {
      for (const unsub of unsubscribers) {
        try {
          unsub();
        } catch {
          // ignore cleanup errors
        }
      }
      if (api.stopTaskResourcesStream) {
        api.stopTaskResourcesStream().catch(() => {});
      }
    };
  }, [queryClient]);
}
