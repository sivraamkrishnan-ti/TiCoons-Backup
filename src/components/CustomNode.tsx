import { Handle, Position } from "@xyflow/react";
import { cn } from "@/lib/utils";
import { MilestoneModal } from "./MilestoneModal";
import { RevenuePlanModal } from "./RevenuePlanModal";
import { EditTrilovationModal } from "./EditTrilovationModal";
import { Button } from "./ui/button";
import {
  Flag,
  LineChart,
  Play,
  Pause,
  Archive,
  DollarSign,
  ListTodo,
  Edit,
  Shield,
} from "lucide-react";
import type { Database } from "@/lib/database.types";

const RUNWAY_WARNING_THRESHOLD = 5;

interface CustomNodeProps {
  data: {
    type: "ticoon" | "trilovation" | "investor";
    label: string;
    subLabel?: string;
    runway?: number;
    capital?: number;
    totalCash?: number;
    dailyCost?: number;
    weeklyRevenue?: number;
    isSelected?: boolean;
    isRelated?: boolean;
    status?: Database["public"]["Enums"]["trilovation_status"];
    isCEO?: boolean;
    ceoName?: string;
    onSuccess?: () => void;
  };
}

const StatusIcon = ({
  status,
}: {
  status?: Database["public"]["Enums"]["trilovation_status"];
}) => {
  if (!status) return null;

  const iconProps = {
    className: cn(
      "h-4 w-4",
      status === "ACTIVE" && "text-emerald-500",
      status === "PAUSED" && "text-amber-500",
      status === "ABANDONED" && "text-red-500",
      status === "SOLD" && "text-blue-500",
      status === "INBACKLOG" && "text-gray-500"
    ),
  };

  switch (status) {
    case "ACTIVE":
      return <Play {...iconProps} />;
    case "PAUSED":
      return <Pause {...iconProps} />;
    case "ABANDONED":
      return <Archive {...iconProps} />;
    case "SOLD":
      return <DollarSign {...iconProps} />;
    case "INBACKLOG":
      return <ListTodo {...iconProps} />;
    default:
      return null;
  }
};

export function CustomNode({ data, id }: CustomNodeProps & { id: string }) {
  const {
    type,
    label,
    subLabel,
    runway,
    capital,
    totalCash,
    dailyCost,
    weeklyRevenue,
    isSelected,
    isRelated,
    status,
    isCEO,
    ceoName,
    onSuccess,
  } = data;

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (type === "trilovation") {
      e.stopPropagation();
      // Find and click the edit button
      const editButton = document.querySelector(
        `[data-testid="trilovation-${id}-edit-button"]`
      ) as HTMLButtonElement;
      editButton?.click();
    }
  };

  return (
    <div
      data-testid={id}
      onDoubleClick={handleDoubleClick}
      className={cn(
        "shadow-[0_2px_14px_0_rgba(0,0,0,0.05)] border-[0.5px] p-4 relative transition-all duration-200",
        // Base background colors
        type === "ticoon" && "bg-[hsl(227,49%,97%)]",
        type === "trilovation" && "bg-[hsl(222,57%,97%)]",
        type === "investor" && "bg-[hsl(224,32%,97%)]",
        // Runway background overrides
        runway === 0 && "bg-[#ffa4a4]",
        runway === 1 && "bg-[#f7d6b3]", 
        runway !== undefined && runway > 1 && runway <= RUNWAY_WARNING_THRESHOLD && "bg-[#fbc1c1]",
        // Dimensions
        type === "trilovation"
          ? "rounded-2xl w-[400px] h-[220px]"
          : "rounded-full w-[240px] h-[100px]",
        type === "ticoon" && "w-[240px] h-[70px]",
        // Border colors
        type === "ticoon" && "border-[#1b264f]/10",
        type === "trilovation" && "border-[#274690]/10",
        type === "investor" && "border-[#576ca8]/10",
        // Selection states with enhanced backgrounds
        isSelected && [
          "ring-4 ring-blue-500",
          "shadow-[0_0_30px_rgba(59,130,246,0.5)]",
          "scale-105",
          "bg-[hsl(223,77%,86%)]",
          "border-blue-400",
        ],
        isRelated && [
          "ring-4 ring-blue-300/70",
          "shadow-[0_0_20px_rgba(147,197,253,0.3)]",
          "bg-[hsl(223,77%,87%)]",
          "border-blue-300",
        ],
        // Hover state
        "hover:shadow-[0_0_20px_rgba(255,255,255,0.1)] hover:scale-[1.02]"
      )}
    >
      {type === "trilovation" && (
        <>
          {status && (
            <div className="absolute top-2 left-3">
              <StatusIcon status={status} />
            </div>
          )}
          {totalCash !== undefined && (
            <div className="absolute top-2 right-3 text-xs font-medium text-[#274690]">
              ${totalCash.toLocaleString()}
            </div>
          )}
        </>
      )}

      {type === "ticoon" && isCEO && (
        <div className="absolute top-1/2 right-2 transform -translate-y-1/2">
          <Shield className="h-5 w-5 text-yellow-500 drop-shadow-sm fill-yellow-500 stroke-yellow-700 stroke-2" />
        </div>
      )}

      {type === "ticoon" && (
        <Handle
          type="source"
          position={Position.Right}
          className="!w-4 !h-4 !-right-4 !bg-[#1b264f] !border-4 !border-white !shadow-lg !rounded-full"
          style={{ transform: "translateX(0)" }}
        />
      )}
      {type === "trilovation" && (
        <>
          <Handle
            type="target"
            position={Position.Left}
            className="!w-4 !h-4 !-left-4 !bg-[#274690] !border-4 !border-white !shadow-lg !rounded-full"
            style={{ transform: "translateX(0)" }}
          />
          <Handle
            type="source"
            position={Position.Right}
            className="!w-4 !h-4 !-right-4 !bg-[#576ca8] !border-4 !border-white !shadow-lg !rounded-full"
            style={{ transform: "translateX(0)" }}
          />
        </>
      )}
      {type === "investor" && (
        <Handle
          type="target"
          position={Position.Left}
          className="!w-4 !h-4 !-left-4 !bg-[#576ca8] !border-4 !border-white !shadow-lg !rounded-full"
          style={{ transform: "translateX(0)" }}
        />
      )}

      <div
        className={cn(
          "h-full flex flex-col",
          type === "ticoon" && "justify-center"
        )}
      >
        <div className="text-center">
          <h3
            className={cn(
              "font-semibold truncate",
              type === "ticoon" && "text-[#1b264f]",
              type === "trilovation" && "text-[#274690]",
              type === "investor" && "text-[#576ca8]"
            )}
          >
            {label}
          </h3>

          {subLabel && type !== "ticoon" && (
            <p className="text-sm text-[#302b27]/70 mt-1 mb-2 line-clamp-2 h-[2.5rem] min-h-[2.5rem]">
              {subLabel}
            </p>
          )}

          {type === "trilovation" && ceoName && (
            <p className="text-xs text-[#274690] font-medium flex items-center justify-center gap-1 pb-2">
              <Shield className="h-3 w-3 text-yellow-500 fill-yellow-500 stroke-yellow-700 stroke-2" />
              CEO: {ceoName}
            </p>
          )}
        </div>

        {type !== "ticoon" && (
          <>
            <div className="flex-1" />
            <div className="w-full h-px bg-[#302b27]/10 mb-2 flex-shrink-0" />
          </>
        )}

        <div className="flex flex-col items-center gap-1.5">
          {capital && (
            <div className="text-sm text-center">
              <span className="text-[#302b27]/70">Capital:</span>{" "}
              <span
                className={cn(
                  "font-medium",
                  type === "ticoon" && "text-[#1b264f]",
                  type === "trilovation" && "text-[#274690]",
                  type === "investor" && "text-[#576ca8]"
                )}
              >
                ${capital.toLocaleString()}
              </span>
            </div>
          )}

          {runway !== undefined && runway !== null && (
            <div className="text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-[#302b27]/70">Runway:</span>{" "}
                <span
                  className={cn(
                    "font-medium",
                    runway === 0 && "text-red-600",
                    runway === 1 && "text-red-600",
                    runway > 1 &&
                      runway <= RUNWAY_WARNING_THRESHOLD &&
                      "text-amber-600",
                    runway > RUNWAY_WARNING_THRESHOLD && "text-emerald-600"
                  )}
                >
                  {runway === 0 ? "No runway" : `${runway} weekdays`}
                </span>
              </div>
              <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    runway === 0 && "bg-red-500 w-full opacity-20",
                    runway === 1 && "bg-red-500",
                    runway > 1 &&
                      runway <= RUNWAY_WARNING_THRESHOLD &&
                      "bg-amber-500",
                    runway > RUNWAY_WARNING_THRESHOLD && "bg-emerald-500"
                  )}
                  style={{
                    width:
                      runway === 0
                        ? "100%"
                        : `${Math.min((runway / 20) * 100, 100)}%`,
                  }}
                />
              </div>
              <div className="w-full h-px bg-[#302b27]/10 mt-2 flex-shrink-0" />
            </div>
          )}

          {type === "trilovation" && (
            <>
              <div className="flex items-center gap-2">
                {dailyCost !== undefined && (
                  <div className="flex items-center gap-1 text-red-500 text-sm">
                    <span>↓</span>
                    <span>${dailyCost.toLocaleString()}/wk-day</span>
                  </div>
                )}
                {weeklyRevenue !== undefined && (
                  <div className="flex items-center gap-1 text-emerald-500 text-sm">
                    <span>↑</span>
                    <span>${weeklyRevenue.toLocaleString()}/w</span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 mt-2">
                <EditTrilovationModal
                  trilovationId={id.replace("trilovation-", "")}
                  trigger={
                    <Button
                      variant="default"
                      className="bg-indigo-400 hover:bg-indigo-500 text-white shadow-md"
                      data-testid={`trilovation-${id}-edit-button`}
                    >
                      <Edit className="h-4 w-4" />
                      Edit
                    </Button>
                  }
                  onSuccess={onSuccess}
                />
                <MilestoneModal
                  trilovationId={id.replace("trilovation-", "")}
                  trigger={
                    <Button
                      variant="default"
                      className="bg-blue-500 hover:bg-blue-700 text-white shadow-md"
                      data-testid={`trilovation-${id}-milestones-button`}
                    >
                      <Flag className="h-4 w-4" />
                      Milestones
                    </Button>
                  }
                  onSuccess={onSuccess}
                />
                <RevenuePlanModal
                  trilovationId={id.replace("trilovation-", "")}
                  trigger={
                    <Button
                      variant="default"
                      className="bg-green-500 hover:bg-green-700 text-white shadow-md"
                    >
                      <LineChart className="h-4 w-4" />
                      Revenue Plan
                    </Button>
                  }
                  onSuccess={onSuccess}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
