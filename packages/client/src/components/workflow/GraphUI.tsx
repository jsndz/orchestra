import { useCallback, useEffect, useState } from "react";
import ReactFlow, {
  Background,
  Controls,
  MarkerType,
  type Node,
  type Edge,
  type Connection,
  NodeChange,
  EdgeChange,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  ConnectionLineType,
  Position,
  ReactFlowProvider,
  useReactFlow,
} from "reactflow";
import "reactflow/dist/style.css";

import { Dependency, nodeTypes, Task } from "@/types";
import {
  useDeleteTask,
  useDeleteDependency,
  useAddDependency,
  useUpdateTask,
  useAddTask,
} from "@/hooks/useTasks";
import { analyze } from "@/api/tasks";
import { toast } from "@/components/common/Toast";
import NodeDrawer from "./NodeDrawer";
import { Button } from "@/components/ui/button";
import {
  Plus,
  Sparkles,
  Maximize2,
  Sliders,
} from "lucide-react";

export function toReactFlowGraphFromLevels(
  levels: Task[][],
  deps: Dependency[],
) {
  const horizontalSpacing = 360;
  const verticalSpacing = 150;

  const nodes: Node[] = [];

  (levels || []).forEach((levelTasks, levelIndex) => {
    if (!Array.isArray(levelTasks)) return;
    const totalHeight = levelTasks.length * verticalSpacing;
    const startY = -totalHeight / 2;

    levelTasks.forEach((task, i) => {
      if (!task || !task.id) return;
      const hasCoords = typeof task.x === "number" && typeof task.y === "number";
      nodes.push({
        id: task.id,
        type: "custom",
        position: hasCoords
          ? { x: task.x!, y: task.y! }
          : {
              x: levelIndex * horizontalSpacing,
              y: startY + i * verticalSpacing,
            },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        data: {
          id: task.id,
          label: task.name || task.id,
          subLabel: task.cwd || ".",
          type: task.type || "job",
          command: task.command || "",
          onwatch: Boolean(task.watch),
          ready: task.ready,
        },
      });
    });
  });

  const edges: Edge[] = (deps || []).filter(Boolean).map((d) => ({
    id: `${d.from}->${d.to}`,
    source: d.from,
    target: d.to,
    type: "smoothstep",
    animated: true,
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: "#e1f4f3",
      width: 14,
      height: 14,
    },
    style: {
      stroke: "#e1f4f3",
      strokeWidth: 2,
    },
  }));

  return { nodes, edges };
}

function DependencyGraphInner({
  apiData,
  editingTask,
  setEditingTask,
  onOpenTemplates,
  onOpenNewTask,
}: {
  apiData: { tasks: Task[]; dependencies: Dependency[] };
  editingTask: Task | null;
  setEditingTask: (task: Task | null) => void;
  onOpenTemplates?: () => void;
  onOpenNewTask?: () => void;
}) {
  const reactFlowInstance = useReactFlow();
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [levels, setLevels] = useState<Task[][]>([]);

  const deleteTaskMutation = useDeleteTask();
  const deleteDependencyMutation = useDeleteDependency();
  const addDependencyMutation = useAddDependency();
  const updateTaskMutation = useUpdateTask();
  const addTaskMutation = useAddTask();

  // Fetch topological levels for graph layout
  useEffect(() => {
    analyze("parallel").then((res) => {
      if (res.ok) {
        setLevels(res.levels);
      }
    });
  }, [apiData.tasks, apiData.dependencies]);

  // Construct React Flow graph
  useEffect(() => {
    const { nodes: flowNodes, edges: flowEdges } = toReactFlowGraphFromLevels(
      levels,
      apiData.dependencies,
    );
    setNodes(flowNodes);
    setEdges(flowEdges);
  }, [levels, apiData.dependencies]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) =>
      setNodes((nds) => applyNodeChanges(changes, nds)),
    [],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) =>
      setEdges((eds) => applyEdgeChanges(changes, eds)),
    [],
  );

  const onNodesDelete = useCallback(
    (deletedNodes: Node[]) => {
      deletedNodes.forEach((node) => {
        deleteTaskMutation.mutate(node.id);
      });
    },
    [deleteTaskMutation],
  );

  const onEdgesDelete = useCallback(
    (deletedEdges: Edge[]) => {
      deletedEdges.forEach((edge) => {
        deleteDependencyMutation.mutate({
          from: edge.source,
          to: edge.target,
        });
      });
    },
    [deleteDependencyMutation],
  );

  const introducesCycle = useCallback(
    (fromId: string, toId: string) => {
      const adj: Record<string, string[]> = {};
      for (const dep of (apiData?.dependencies || [])) {
        if (!dep || !dep.from) continue;
        if (!adj[dep.from]) adj[dep.from] = [];
        adj[dep.from].push(dep.to);
      }
      const visited = new Set<string>();
      const queue = [toId];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        if (curr === fromId) return true;
        visited.add(curr);
        for (const neighbor of adj[curr] ?? []) {
          if (!visited.has(neighbor)) {
            queue.push(neighbor);
          }
        }
      }
      return false;
    },
    [apiData?.dependencies],
  );

  const onNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      const task = (apiData?.tasks || []).find((t) => t && t.id === node.id);
      if (task) {
        updateTaskMutation.mutate({
          id: task.id,
          updates: {
            x: Math.round(node.position.x),
            y: Math.round(node.position.y),
          },
        });
      }
    },
    [apiData?.tasks, updateTaskMutation],
  );

  const onConnect = useCallback(
    (params: Connection) => {
      if (!params.source || !params.target) return;

      if (params.source === params.target) {
        toast.error("A step cannot depend on itself");
        return;
      }

      if (introducesCycle(params.source, params.target)) {
        toast.error("Connecting these nodes would introduce a dependency cycle!");
        return;
      }

      const edgeId = `${params.source}->${params.target}`;
      const alreadyExists = edges.some(
        (e) => e.source === params.source && e.target === params.target,
      );
      if (alreadyExists) return;

      // Optimistically show the edge immediately while IPC persists it
      setEdges((eds) =>
        addEdge(
          {
            ...params,
            id: edgeId,
            type: "smoothstep",
            animated: true,
            markerEnd: {
              type: MarkerType.ArrowClosed,
              color: "#e1f4f3",
              width: 14,
              height: 14,
            },
            style: {
              stroke: "#e1f4f3",
              strokeWidth: 2,
            },
          },
          eds,
        ),
      );

      addDependencyMutation.mutate(
        {
          from: params.source,
          to: params.target,
        },
        {
          onError: (err: any) => {
            setEdges((eds) => eds.filter((e) => e.id !== edgeId));
            toast.error(err?.message || "Failed to save connection");
          },
        },
      );
    },
    [addDependencyMutation, introducesCycle, edges],
  );

  const onNodeClick = useCallback(
    (_: any, node: Node) => {
      const task = (apiData?.tasks || []).find((t) => t && t.id === node.id);
      if (!task) return;
      setEditingTask(task);
    },
    [apiData?.tasks, setEditingTask],
  );

  // Auto Layout / Tidy Graph
  const handleAutoLayout = useCallback(() => {
    analyze("parallel").then((res) => {
      if (res.ok && res.levels) {
        const horizontalSpacing = 360;
        const verticalSpacing = 150;
        const updatedNodes = nodes.map((node) => {
          let lvlIdx = 0;
          let itemIdx = 0;
          res.levels.forEach((lvl: Task[], l: number) => {
            const idx = lvl.findIndex((t: Task) => t.id === node.id);
            if (idx !== -1) {
              lvlIdx = l;
              itemIdx = idx;
            }
          });
          const totalH = (res.levels[lvlIdx]?.length || 1) * verticalSpacing;
          const startY = -totalH / 2;
          const newPos = {
            x: lvlIdx * horizontalSpacing,
            y: startY + itemIdx * verticalSpacing,
          };

          // Save position to task
          updateTaskMutation.mutate({
            id: node.id,
            updates: { x: newPos.x, y: newPos.y },
          });

          return { ...node, position: newPos };
        });

        setNodes(updatedNodes);
        setTimeout(() => reactFlowInstance.fitView({ padding: 0.2 }), 50);
        toast.success("Graph organized into neat columns");
      }
    });
  }, [nodes, updateTaskMutation, reactFlowInstance]);

  // Handle Save in NodeDrawer (supports both create and update)
  const handleSaveDrawer = async (
    taskId: string,
    updates: Partial<Task>,
    newDependencies: string[],
  ) => {
    const isNew = taskId.startsWith("task_temp_");

    if (isNew) {
      const created = await addTaskMutation.mutateAsync({
        name: updates.name || `task_${(apiData?.tasks || []).length + 1}`,
        cwd: updates.cwd || ".",
        command: updates.command || "echo 'task'",
        type: updates.type || "job",
        ready: updates.ready,
        env: updates.env,
        retries: updates.retries,
        timeout: updates.timeout,
        watch: updates.watch,
      });

      // Link any selected prerequisites
      for (const fromId of newDependencies) {
        if (created?.id) {
          await addDependencyMutation.mutateAsync({ from: fromId, to: created.id });
        }
      }

      toast.success(`Created task "${updates.name}"`);
    } else {
      await updateTaskMutation.mutateAsync({ id: taskId, updates });

      // Reconcile dependencies: dependencies where to === taskId
      const currentIncomingDeps = (apiData?.dependencies || []).filter((d) => d.to === taskId);
      const currentFromIds = currentIncomingDeps.map((d) => d.from);

      // Remove deleted dependencies
      for (const dep of currentIncomingDeps) {
        if (!newDependencies.includes(dep.from)) {
          await deleteDependencyMutation.mutateAsync({ from: dep.from, to: taskId });
        }
      }

      // Add new dependencies
      for (const fromId of newDependencies) {
        if (!currentFromIds.includes(fromId)) {
          await addDependencyMutation.mutateAsync({ from: fromId, to: taskId });
        }
      }

      toast.success(`Updated task "${updates.name}"`);
    }

    setEditingTask(null);
  };

  const handleDeleteDrawer = async (taskId: string) => {
    if (!taskId.startsWith("task_temp_")) {
      await deleteTaskMutation.mutateAsync(taskId);
    }
    setEditingTask(null);
  };

  return (
    <div className="w-full h-full relative bg-[#09090b]">
      {/* Floating Canvas Top Toolbar */}
      <div className="absolute top-4 left-4 z-20 flex items-center gap-2">
        {onOpenNewTask && (
          <Button
            onClick={onOpenNewTask}
            size="sm"
            className="h-8 px-3 rounded-none font-mono text-[10px] font-bold uppercase bg-accent text-background hover:bg-accent/90 flex items-center gap-1.5 shadow-[0_0_12px_rgba(225,244,243,0.2)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Step</span>
          </Button>
        )}
        <Button
          onClick={handleAutoLayout}
          size="sm"
          variant="outline"
          className="h-8 px-3 rounded-none font-mono text-[10px] uppercase border-white/10 bg-card/80 hover:bg-card hover:border-accent/40 text-foreground flex items-center gap-1.5 backdrop-blur-md cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5 text-accent" />
          <span>Tidy Graph</span>
        </Button>
        <Button
          onClick={() => reactFlowInstance.fitView({ padding: 0.2 })}
          size="sm"
          variant="outline"
          className="h-8 px-3 rounded-none font-mono text-[10px] uppercase border-white/10 bg-card/80 hover:bg-card hover:border-white/20 text-muted-foreground hover:text-foreground flex items-center gap-1.5 backdrop-blur-md cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Fit View</span>
        </Button>
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodesDelete={onNodesDelete}
        onEdgesDelete={onEdgesDelete}
        onNodeDragStop={onNodeDragStop}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        nodeTypes={nodeTypes}
        connectionRadius={32}
        connectionLineType={ConnectionLineType.SmoothStep}
        connectionLineStyle={{ stroke: "#e1f4f3", strokeWidth: 2 }}
        fitView
        minZoom={0.2}
        maxZoom={1.5}
      >
        <Background color="rgba(255, 255, 255, 0.05)" gap={24} size={1} />
        <Controls
          className="!m-4 !border-white/10"
          showInteractive={false}
        />
      </ReactFlow>

      {/* Empty State Overlay */}
      {(apiData?.tasks || []).length === 0 && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 bg-black/40 backdrop-blur-[2px] pointer-events-auto">
          <div className="p-8 max-w-md w-full bg-card border border-white/10 text-center space-y-4 shadow-2xl">
            <div className="w-10 h-10 mx-auto flex items-center justify-center bg-accent/10 border border-accent/20 text-accent">
              <Plus className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold font-mono tracking-wider uppercase text-foreground">
                No Tasks in Workflow
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Add commands and background services to build your automated workflow.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
              <Button
                onClick={onOpenNewTask}
                className="w-full sm:w-auto h-9 px-4 rounded-none font-mono text-xs uppercase bg-accent text-background hover:bg-accent/90 font-bold cursor-pointer"
              >
                + Add Step
              </Button>
              {onOpenTemplates && (
                <Button
                  onClick={onOpenTemplates}
                  variant="outline"
                  className="w-full sm:w-auto h-9 px-4 rounded-none font-mono text-xs uppercase border-white/15 hover:border-white/30 text-foreground cursor-pointer flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-accent" />
                  <span>Choose Template</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Node Inspector & Creator */}
      <NodeDrawer
        task={editingTask}
        allTasks={apiData?.tasks || []}
        isOpen={Boolean(editingTask)}
        isNew={Boolean(editingTask?.id?.startsWith("task_temp_"))}
        onClose={() => setEditingTask(null)}
        onSave={handleSaveDrawer}
        onDelete={handleDeleteDrawer}
      />
    </div>
  );
}

export function DependencyGraph({
  apiData,
  editingTask,
  setEditingTask,
  onOpenTemplates,
  onOpenNewTask,
}: {
  apiData: { tasks: Task[]; dependencies: Dependency[] };
  editingTask: Task | null;
  setEditingTask: (task: Task | null) => void;
  onOpenTemplates?: () => void;
  onOpenNewTask?: () => void;
}) {
  return (
    <ReactFlowProvider>
      <DependencyGraphInner
        apiData={apiData}
        editingTask={editingTask}
        setEditingTask={setEditingTask}
        onOpenTemplates={onOpenTemplates}
        onOpenNewTask={onOpenNewTask}
      />
    </ReactFlowProvider>
  );
}
