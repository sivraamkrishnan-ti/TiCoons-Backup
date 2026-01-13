import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { handleError } from "@/lib/handle-error";

interface MakeInvestmentProps {
  userId: string;
  trilovationId: string;
  userCapital: number;
  onSuccess?: () => void;
}

export function MakeInvestment({
  userId,
  trilovationId,
  userCapital,
  onSuccess,
}: MakeInvestmentProps) {
  const [amount, setAmount] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { showToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const investmentAmount = parseFloat(amount);

    if (investmentAmount > userCapital) {
      showToast({
        title: "Error",
        description: "Investment amount cannot exceed your available capital.",
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    try {
      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "MakeInvestment.tsx:39",
            message: "Before RPC call",
            data: { userId, trilovationId, investmentAmount, userCapital },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "A",
          }),
        }
      ).catch(() => {});
      // #endregion

      const { data: rpcData, error: transactionError } = await supabase.rpc(
        "make_investment",
        {
          p_investor_id: userId,
          p_trilovation_id: trilovationId,
          p_amount: investmentAmount,
        }
      );

      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "MakeInvestment.tsx:50",
            message: "After RPC call",
            data: {
              hasError: !!transactionError,
              error: transactionError
                ? {
                    message: transactionError.message,
                    code: transactionError.code,
                    details: transactionError.details,
                    hint: transactionError.hint,
                  }
                : null,
              hasData: !!rpcData,
              data: rpcData,
            },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "A",
          }),
        }
      ).catch(() => {});
      // #endregion

      if (transactionError) {
        // #region agent log
        fetch(
          "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              location: "MakeInvestment.tsx:55",
              message: "RPC error detected",
              data: {
                error: transactionError.message,
                code: transactionError.code,
              },
              timestamp: Date.now(),
              sessionId: "debug-session",
              runId: "run1",
              hypothesisId: "A",
            }),
          }
        ).catch(() => {});
        // #endregion
        throw transactionError;
      }

      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "MakeInvestment.tsx:61",
            message: "RPC call succeeded, checking data",
            data: { rpcData },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "E",
          }),
        }
      ).catch(() => {});
      // #endregion

      // Verify investment was actually created in DB
      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "MakeInvestment.tsx:64",
            message: "Before verification query",
            data: { userId, trilovationId, investmentAmount },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "B",
          }),
        }
      ).catch(() => {});
      // #endregion

      const { data: verifyData, error: verifyError } = await supabase
        .from("investments")
        .select("*")
        .eq("investor_id", userId)
        .eq("trilovation_id", trilovationId)
        .eq("amount", investmentAmount)
        .order("created_at", { ascending: false })
        .limit(1);

      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "MakeInvestment.tsx:75",
            message: "After verification query",
            data: {
              hasError: !!verifyError,
              error: verifyError ? verifyError.message : null,
              foundInvestment: !!verifyData && verifyData.length > 0,
              investmentCount: verifyData?.length || 0,
              investmentId: verifyData?.[0]?.id || null,
            },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "B",
          }),
        }
      ).catch(() => {});
      // #endregion

      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "MakeInvestment.tsx:78",
            message: "Before success callbacks",
            data: { hasOnSuccess: !!onSuccess },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "D",
          }),
        }
      ).catch(() => {});
      // #endregion

      // Reset form
      setAmount("");
      onSuccess?.();

      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "MakeInvestment.tsx:75",
            message: "After onSuccess callback",
            data: {},
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "D",
          }),
        }
      ).catch(() => {});
      // #endregion

      showToast({
        title: "Success",
        description: "Investment made successfully",
        variant: "default",
      });
    } catch (error) {
      // #region agent log
      fetch(
        "http://127.0.0.1:7244/ingest/236097bf-1af4-416d-8a4f-9fb85011bd80",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location: "MakeInvestment.tsx:85",
            message: "Error caught in catch block",
            data: {
              error: error instanceof Error ? error.message : String(error),
            },
            timestamp: Date.now(),
            sessionId: "debug-session",
            runId: "run1",
            hypothesisId: "A",
          }),
        }
      ).catch(() => {});
      // #endregion
      console.error("Error making investment:", error);
      showToast(handleError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="amount"
          className="block text-sm font-medium text-gray-700"
        >
          Investment Amount ($)
        </label>
        <input
          type="number"
          id="amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
          min="0"
          max={userCapital}
          step="0.01"
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-purple-500 focus:ring-purple-500"
        />
        <p className="mt-1 text-sm text-gray-500">
          Available Capital: ${userCapital.toLocaleString()}
        </p>
      </div>

      <button
        type="submit"
        disabled={
          isSubmitting ||
          !amount ||
          parseFloat(amount) <= 0 ||
          parseFloat(amount) > userCapital
        }
        className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50"
      >
        {isSubmitting ? "Investing..." : "Make Investment"}
      </button>
    </form>
  );
}
