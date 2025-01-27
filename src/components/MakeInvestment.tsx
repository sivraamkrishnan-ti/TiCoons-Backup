import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/lib/toast-context';
import { handleError } from '@/lib/handle-error';

interface MakeInvestmentProps {
  investorId: string;
  trilovationId: string;
  investorCapital: number;
  onSuccess?: () => void;
}

export function MakeInvestment({ investorId, trilovationId, investorCapital, onSuccess }: MakeInvestmentProps) {
  const [amount, setAmount] = useState('');
  const [ownershipPercentage, setOwnershipPercentage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentOwnership, setCurrentOwnership] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { showToast } = useToast();

  useEffect(() => {
    async function fetchCurrentOwnership() {
      try {
        const { data, error } = await supabase.rpc('get_total_ownership_percentage', {
          p_trilovation_id: trilovationId
        });

        if (error) throw error;
        setCurrentOwnership(data || 0);
      } catch (error) {
        console.error('Error fetching current ownership:', error);
        showToast(handleError(error));
      } finally {
        setIsLoading(false);
      }
    }

    fetchCurrentOwnership();
  }, [trilovationId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const investmentAmount = parseFloat(amount);
    const ownership = parseFloat(ownershipPercentage);

    if (investmentAmount > investorCapital) {
      showToast({
        title: 'Error',
        description: 'Investment amount cannot exceed your available capital.',
        variant: 'destructive'
      });
      setIsSubmitting(false);
      return;
    }

    if (currentOwnership !== null && (currentOwnership + ownership) > 100) {
      showToast({
        title: 'Error',
        description: `Total ownership would exceed 100%. Current total: ${currentOwnership}%, Requested: ${ownership}%`,
        variant: 'destructive'
      });
      setIsSubmitting(false);
      return;
    }

    try {
      // Start a transaction
      const { error: transactionError } = await supabase.rpc('make_investment', {
        p_investor_id: investorId,
        p_trilovation_id: trilovationId,
        p_amount: investmentAmount,
        p_ownership_percentage: ownership
      });

      if (transactionError) throw transactionError;

      // Reset form
      setAmount('');
      setOwnershipPercentage('');
      onSuccess?.();
      
      showToast({
        title: 'Success',
        description: 'Investment made successfully',
        variant: 'default'
      });
    } catch (error) {
      console.error('Error making investment:', error);
      showToast(handleError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return <div className="text-center">Loading current ownership...</div>;
  }

  const availableOwnership = currentOwnership !== null ? (100 - currentOwnership) : 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="amount" className="block text-sm font-medium text-gray-700">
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

      <div>
        <label htmlFor="ownershipPercentage" className="block text-sm font-medium text-gray-700">
          Ownership Percentage (%)
        </label>
        <input
          type="number"
          id="ownershipPercentage"
          value={ownershipPercentage}
          onChange={(e) => setOwnershipPercentage(e.target.value)}
          required
          min="0.01"
          max={availableOwnership}
          step="0.01"
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-purple-500 focus:ring-purple-500"
        />
        <p className="mt-1 text-sm text-gray-500">
          Available Ownership: {availableOwnership.toFixed(2)}%
          {currentOwnership !== null && currentOwnership > 0 && ` (Current total: ${currentOwnership.toFixed(2)}%)`}
        </p>
      </div>

      <button
        type="submit"
        disabled={isSubmitting || !amount || !ownershipPercentage || 
          parseFloat(amount) <= 0 || 
          parseFloat(ownershipPercentage) <= 0 || 
          parseFloat(amount) > investorCapital ||
          (currentOwnership !== null && (parseFloat(ownershipPercentage) + currentOwnership) > 100)}
        className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-purple-600 hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50"
      >
        {isSubmitting ? 'Investing...' : 'Make Investment'}
      </button>
    </form>
  );
} 