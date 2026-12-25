import ReactFlow, {
  Background,
  Controls,
  MarkerType,
  type Node,
  type Edge,
  Position,
} from "reactflow";
import "reactflow/dist/style.css";

import { Dependency, Task } from "@/types";
import { useEffect, useState } from "react";
import { analyze } from "@/api/tasks";
import ExecNode from "./ExecNode";

const nodeTypes = {
  custom: ExecNode,
};

function toReactFlowGraphFromLevels(
  levels: Task[][],
  deps: Dependency[],
  selectedId: string | null,
  allTasks: Task[],
) {
  const horizontalSpacing = 380;
  const verticalSpacing = 160;
  const nodes: Node[] = [];

  levels.forEach((levelTasks, levelIndex) => {
    const totalHeight = levelTasks.length * verticalSpacing;
    const startY = -totalHeight / 2;
    levelTasks.forEach((task, i) => {
      const hasCoords = typeof task.x === "number" && typeof task.y === "number";
      nodes.push({
        id: task.id,
        type: "custom",
        position: hasCoords
          ? { x: task.x!, y: task.y! }
          : { x: levelIndex * horizontalSpacing, y: startY + i * verticalSpacing },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        data: {
          id: task.id,
          label: task.name,
          subLabel: task.cwd,
          type: task.type,
          command: task.command,
          state: task.status,
          ready: task.ready,
          isSelected: task.id === selectedId,
        },
      });
    });
  });

  const edges: Edge[] = deps.map((d) => {
    const source = allTasks.find((t) => t.id === d.from);
    const dest = allTasks.find((t) => t.id === d.to);

    let edgeColor = "rgba(255, 255, 255, 0.2)";
    let animated = false;

    if (source?.status === "failed") {
      edgeColor = "#ef4444";
    } else if (dest?.status === "completed" || dest?.status === "ready") {
      edgeColor = "#10b981";
    } else if (source?.status === "completed" || source?.status === "ready") {
      edgeColor = "#34d399";
    } else if (source?.status === "running" || source?.status === "starting") {
      edgeColor = "#38bdf8";
      animated = true;
    }

    return {
      id: `${d.from}->${d.to}`,
      source: d.from,
      target: d.to,
      type: "smoothstep",
      animated,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: edgeColor,
        width: 14,
        height: 14,
      },
      style: {
        stroke: edgeColor,
        strokeWidth: 2,
        transition: "stroke 0.3s ease",
      },
    };
  });

  return { nodes, edges };
}

export function ExecGraph({
  apiData,
  selectedId,
  onNodeClick,
}: {
  apiData: { tasks: Task[]; dependencies: Dependency[] };
  selectedId: string | null;
  onNodeClick?: (taskId: string) => void;
}) {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [levels, setLevels] = useState<Task[][]>([]);

  useEffect(() => {
    analyze("parallel").then((res) => {
      if (res.ok) {
        setLevels(res.levels);
      }
    });
  }, [apiData.tasks, apiData.dependencies]);

  useEffect(() => {
    const { nodes: flowNodes, edges: flowEdges } = toReactFlowGraphFromLevels(
      levels,
      apiData.dependencies,
      selectedId,
      apiData.tasks,
    );
    setNodes(flowNodes);
    setEdges(flowEdges);
  }, [levels, apiData.dependencies, apiData.tasks, selectedId]);

  return (
    <div className="w-full h-full relative bg-[#09090b]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={(_, node) => {
          if (onNodeClick) onNodeClick(node.id);
        }}
        fitView
        minZoom={0.2}
        maxZoom={1.5}
      >
        <Background color="rgba(255, 255, 255, 0.05)" gap={24} size={1} />
        <Controls showInteractive={false} className="!border-white/10" />
      </ReactFlow>
    </div>
  );
}
export default ExecGraph;