import { useEffect } from "react";
import { Routes, Route } from "react-router-dom";

import AppShell from "@/components/layout/AppShell";
import HomePage from "@/pages/HomePage";
import TasksPage from "@/pages/TasksPage";
import ExecutionDashboard from "@/pages/ExecutionDashboard";
import InspectPage from "@/pages/InspectPage";
import SettingsPage from "@/pages/SettingsPage";
import AgentPage from "@/pages/AgentPage";
import McpPage from "@/pages/McpPage";
import TemplatesPage from "@/pages/TemplatesPage";
import { OutputView } from "@/output";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { ToastContainer } from "@/components/common/Toast";
import CommandPalette from "@/components/command/CommandPalette";
import StarterTemplatesModal from "@/components/workflow/StarterTemplatesModal";
import CreateWorkflowModal from "@/components/workflow/CreateWorkflowModal";
import McpSetupModal from "@/components/mcp/McpSetupModal";
import { useModalStore } from "@/store/useModalStore";

function App() {
  const commandPaletteOpen = useModalStore((s) => s.commandPaletteOpen);
  const templatesOpen = useModalStore((s) => s.templatesOpen);
  const mcpOpen = useModalStore((s) => s.mcpOpen);
  const createWorkflowOpen = useModalStore((s) => s.createWorkflowOpen);

  const setCommandPaletteOpen = useModalStore((s) => s.setCommandPaletteOpen);
  const toggleCommandPalette = useModalStore((s) => s.toggleCommandPalette);
  const setTemplatesOpen = useModalStore((s) => s.setTemplatesOpen);
  const setMcpOpen = useModalStore((s) => s.setMcpOpen);
  const setCreateWorkflowOpen = useModalStore((s) => s.setCreateWorkflowOpen);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isCmdOrCtrl = e.metaKey || e.ctrlKey;
      if (isCmdOrCtrl && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggleCommandPalette();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleCommandPalette]);

  return (
    <ErrorBoundary fallbackTitle="Orchestra Desktop App Error">
      <AppShell>
        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                onOpenTemplates={() => setTemplatesOpen(true)}
                onOpenCommandPalette={() => setCommandPaletteOpen(true)}
              />
            }
          />
          <Route
            path="/tasks"
            element={
              <ErrorBoundary fallbackTitle="Workflow Editor Error">
                <TasksPage
                  onOpenTemplates={() => setTemplatesOpen(true)}
                  onOpenCommandPalette={() => setCommandPaletteOpen(true)}
                />
              </ErrorBoundary>
            }
          />
          <Route
            path="/execution"
            element={
              <ErrorBoundary fallbackTitle="Execution Dashboard Error">
                <ExecutionDashboard />
              </ErrorBoundary>
            }
          />
          <Route
            path="/output"
            element={
              <ErrorBoundary fallbackTitle="Output View Error">
                <OutputView />
              </ErrorBoundary>
            }
          />
          <Route
            path="/inspect"
            element={
              <ErrorBoundary fallbackTitle="Analysis View Error">
                <InspectPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="/analysis"
            element={
              <ErrorBoundary fallbackTitle="Analysis View Error">
                <InspectPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="/agent"
            element={
              <ErrorBoundary fallbackTitle="AI Agent Error">
                <AgentPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="/mcp"
            element={
              <ErrorBoundary fallbackTitle="MCP Error">
                <McpPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="/templates"
            element={
              <ErrorBoundary fallbackTitle="Templates Error">
                <TemplatesPage />
              </ErrorBoundary>
            }
          />
          <Route
            path="/settings"
            element={
              <ErrorBoundary fallbackTitle="Settings Error">
                <SettingsPage />
              </ErrorBoundary>
            }
          />
        </Routes>
      </AppShell>

      <ToastContainer />
      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onOpenCreateWorkflow={() => setCreateWorkflowOpen(true)}
      />
      <CreateWorkflowModal
        isOpen={createWorkflowOpen}
        onClose={() => setCreateWorkflowOpen(false)}
      />
      <StarterTemplatesModal
        isOpen={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
      />
      <McpSetupModal
        isOpen={mcpOpen}
        onClose={() => setMcpOpen(false)}
      />
    </ErrorBoundary>
  );
}

export default App;
