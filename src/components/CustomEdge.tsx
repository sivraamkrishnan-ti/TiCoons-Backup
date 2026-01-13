import { EdgeProps, getBezierPath } from "@xyflow/react";
import { FormDialog } from "./FormDialog";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { handleError } from "@/lib/handle-error";
import { useAuth } from "@/lib/auth-context";

interface TransferFundsFormProps {
  trilovationId: string;
  userId: string;
  onSuccess?: () => void;
}

interface EdgeData {
  sourceType?: "ticoon" | "trilovation" | "investor";
  targetType?: "ticoon" | "trilovation" | "investor";
  trilovationId?: string;
  trilovationName?: string;
  userId?: string;
  onSuccess?: () => void;
  isHighlighted?: boolean;
  isCEOEdge?: boolean;
}

function TransferFundsForm({
  trilovationId,
  userId,
  onSuccess,
}: TransferFundsFormProps) {
  const [amount, setAmount] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { showToast } = useToast();

  const handleQuickAdd = (value: number) => {
    const currentAmount = parseFloat(amount) || 0;
    setAmount((currentAmount + value).toString());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    // #region agent log
    fetch("http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "CustomEdge.tsx:40",
        message: "Transfer form submitted",
        data: {
          trilovationId,
          userId,
          amount,
          parsedAmount: parseFloat(amount),
        },
        timestamp: Date.now(),
        sessionId: "debug-session",
        runId: "run1",
        hypothesisId: "A",
      }),
    }).catch(() => {});
    // #endregion
    console.log("Submitting transfer:", { trilovationId, userId, amount });

    try {
      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "CustomEdge.tsx:48",
            message: "Before transfer_funds RPC call",
            data: { trilovationId, userId, amount: parseFloat(amount) },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "A",
          }),
        }
      ).catch(() => {});
      // #endregion
      const { data, error } = await supabase.rpc("transfer_funds", {
        p_trilovation_id: trilovationId,
        p_amount: parseFloat(amount),
        p_user_id: userId,
      });

      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "CustomEdge.tsx:52",
            message: "Transfer response",
            data: {
              hasError: !!error,
              error: error
                ? {
                    message: error.message,
                    code: error.code,
                    details: error.details,
                    hint: error.hint,
                  }
                : null,
              hasData: !!data,
              data: data,
            },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "A",
          }),
        }
      ).catch(() => {});
      // #endregion

      console.log("Transfer response:", { data, error });

      if (error) {
        // #region agent log
        fetch(
          "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              location: "CustomEdge.tsx:58",
              message: "Transfer error detected",
              data: {
                error: error.message,
                code: error.code,
                details: error.details,
                hint: error.hint,
                fullError: JSON.stringify(error),
              },
              timestamp: Date.now(),
              sessionId: "debug-session",
              runId: "run1",
              hypothesisId: "A",
            }),
          }
        ).catch(() => {});
        // #endregion
        console.error("Transfer error:", error);
        throw error;
      }

      showToast({
        title: "Success",
        description: "Cash injection successful!",
        variant: "default",
      });
      onSuccess?.();
      setAmount("");
    } catch (error) {
      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "CustomEdge.tsx:70",
            message: "Error caught in catch block",
            data: {
              error: error instanceof Error ? error.message : String(error),
              errorType: error?.constructor?.name,
              fullError: JSON.stringify(error),
            },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "A",
          }),
        }
      ).catch(() => {});
      // #endregion
      console.error("Error injecting cash:", error);
      showToast(handleError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  console.log("Rendering TransferFundsForm:", {
    trilovationId,
    userId,
    amount,
  });

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="amount"
          className="block text-sm font-medium text-gray-700 mb-2"
        >
          Amount to Inject ($)
        </label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">
            $
          </span>
          <input
            type="number"
            id="amount"
            value={amount}
            onChange={(e) => {
              console.log("Amount changed:", e.target.value);
              setAmount(e.target.value);
            }}
            required
            min="0"
            step="0.01"
            className="pl-7 w-full rounded-lg border-2 border-gray-200 bg-white px-4 py-2 text-sm transition-colors 
                     hover:border-gray-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
            placeholder="Enter amount..."
          />
        </div>
        <div className="flex gap-2 mt-2">
          <button
            type="button"
            onClick={() => handleQuickAdd(100)}
            className="flex-1 px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition-colors"
          >
            +$100
          </button>
          <button
            type="button"
            onClick={() => handleQuickAdd(1000)}
            className="flex-1 px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition-colors"
          >
            +$1,000
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting || !amount || parseFloat(amount) <= 0}
        className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white 
                 bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 
                 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {isSubmitting ? "Injecting..." : "Inject Cash"}
      </button>
    </form>
  );
}

type CustomEdgeProps = EdgeProps & {
  data?: EdgeData;
};

export function CustomEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  data,
  markerEnd,
}: CustomEdgeProps) {
  const { user } = useAuth();
  const currentUserId = user?.id;

  if (!data) return null;

  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const isTrilovationToInvestor =
    data.sourceType === "trilovation" && data.targetType === "investor";
  const isTicoonToTrilovation =
    data.sourceType === "ticoon" && data.targetType === "trilovation";

  // Only show button if current user owns this edge
  const canInjectCash =
    currentUserId &&
    (isTrilovationToInvestor || isTicoonToTrilovation) &&
    data.userId === currentUserId;

  // Calculate position at 35% of the edge length
  const buttonX =
    sourceX + (targetX - sourceX) * (isTicoonToTrilovation ? 0.9 : 0.1);
  const buttonY =
    sourceY + (targetY - sourceY) * (isTicoonToTrilovation ? 0.9 : 0.03);

  // Get the appropriate button label based on the edge type
  const buttonLabel = isTicoonToTrilovation ? "$$ >" : "< $$";

  const edgeStyle = {
    ...style,
    strokeWidth: data.isHighlighted ? 4 : 1.5,
    opacity: data.isHighlighted ? 1 : 0.3,
    transition: "all 0.2s ease-in-out",
    filter: data.isHighlighted
      ? "drop-shadow(0 0 8px rgba(59, 130, 246, 0.5))"
      : undefined,
  };

  return (
    <>
      <path
        data-testid={`edge-${id}`}
        id={id}
        style={edgeStyle}
        className="react-flow__edge-path"
        d={edgePath}
        markerEnd={markerEnd}
      />
      {canInjectCash && data.trilovationId && (
        <foreignObject
          width={120}
          height={40}
          x={buttonX - 60}
          y={buttonY - 20}
          className="edge-foreignobject"
          requiredExtensions="http://www.w3.org/1999/xhtml"
        >
          <div className="flex items-center justify-center w-full h-full">
            <FormDialog
              title={`Inject Cash into ${data.trilovationName}`}
              trigger={
                <button
                  className="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors whitespace-nowrap"
                  onClick={() => console.log("Inject Cash button clicked")}
                >
                  {buttonLabel}
                </button>
              }
            >
              <TransferFundsForm
                trilovationId={data.trilovationId}
                userId={data.userId!}
                onSuccess={data.onSuccess}
              />
            </FormDialog>
          </div>
        </foreignObject>
      )}
    </>
  );
}
