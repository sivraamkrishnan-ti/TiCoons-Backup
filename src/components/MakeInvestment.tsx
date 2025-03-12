import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/lib/toast-context";
import { handleError } from "@/lib/handle-error";

interface MakeInvestmentProps {
  investorId: string;
  trilovationId: string;
  investorCapital: number;
  onSuccess?: () => void;
}

export function MakeInvestment({
  investorId,
  trilovationId,
  investorCapital,
  onSuccess,
}: MakeInvestmentProps) {
  const [amount, setAmount] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { showToast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const investmentAmount = parseFloat(amount);

    if (investmentAmount > investorCapital) {
      showToast({
        title: "Error",
        description: "Investment amount cannot exceed your available capital.",
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    try {
      const { error: transactionError } = await supabase.rpc(
        "make_investment",
        {
          p_investor_id: investorId,
          p_trilovation_id: trilovationId,
          p_amount: investmentAmount,
        }
      );

      if (transactionError) throw transactionError;

      // Reset form
      setAmount("");
      onSuccess?.();

      showToast({
        title: "Success",
        description: "Investment made successfully",
        variant: "default",
      });
    } catch (error) {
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
          max={investorCapital}
          step="0.01"
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-purple-500 focus:ring-purple-500"
        />
        <p className="mt-1 text-sm text-gray-500">
          Available Capital: ${investorCapital.toLocaleString()}
        </p>
      </div>

      <button
        type="submit"
        disabled={
          isSubmitting ||
          !amount ||
          parseFloat(amount) <= 0 ||
          parseFloat(amount) > investorCapital
        }
        className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50"
      >
        {isSubmitting ? "Investing..." : "Make Investment"}
      </button>
    </form>
  );
}
