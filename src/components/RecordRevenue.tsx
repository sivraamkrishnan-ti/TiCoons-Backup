import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { handleError } from "@/lib/handle-error";

interface RecordRevenueProps {
  trilovationId: string;
  onSuccess?: () => void;
}

export function RecordRevenue({
  trilovationId,
  onSuccess,
}: RecordRevenueProps) {
  const [amount, setAmount] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { showToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // Record the revenue
      const { error: revenueError } = await supabase.rpc("record_revenue", {
        p_trilovation_id: trilovationId,
        p_amount: parseFloat(amount),
      });

      if (revenueError) throw revenueError;

      // Reset form
      setAmount("");
      onSuccess?.();

      showToast({
        title: "Success",
        description: "Revenue recorded successfully",
        variant: "default",
      });
    } catch (error) {
      console.error("Error recording revenue:", error);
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
          Revenue Amount ($)
        </label>
        <input
          type="number"
          id="amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
          min="0"
          step="0.01"
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-green-500 focus:ring-green-500"
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting || !amount || parseFloat(amount) <= 0}
        className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-green-600 hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:opacity-50"
      >
        {isSubmitting ? "Recording..." : "Record Revenue"}
      </button>
    </form>
  );
}
