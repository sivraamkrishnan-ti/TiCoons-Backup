import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { FormDialog } from './FormDialog';

interface NodeData {
  type: 'ticoon' | 'trilovation' | 'investor';
  userId?: string;
  trilovationId?: string;
  capital?: number;
  label: string;
  subLabel?: string;
  runway?: number;
  totalCash?: number;
  weeklyCost?: number;
  weeklyRevenue?: number;
  onSuccess?: () => void;
  [key: string]: string | number | boolean | undefined | (() => void);
}

interface ConnectionModalProps {
  sourceNodeData: NodeData;
  targetNodeData: NodeData;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function ConnectionModal({
  sourceNodeData,
  targetNodeData,
  isOpen,
  onOpenChange,
  onSuccess
}: ConnectionModalProps) {
  const [ownershipPercentage, setOwnershipPercentage] = useState('100');
  const [investmentAmount, setInvestmentAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isTicoonToTrilovation = sourceNodeData.type === 'ticoon' && targetNodeData.type === 'trilovation';
  const isTrilovationToInvestor = sourceNodeData.type === 'trilovation' && targetNodeData.type === 'investor';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      if (isTicoonToTrilovation && sourceNodeData.userId && targetNodeData.trilovationId) {
        // Create TiCoon-Trilovation relationship
        const { error: relationshipError } = await supabase
          .from('ticoon_trilovations')
          .insert({
            ticoon_id: sourceNodeData.userId,
            trilovation_id: targetNodeData.trilovationId,
            ownership_percentage: parseFloat(ownershipPercentage)
          });

        if (relationshipError) throw relationshipError;
      } else if (isTrilovationToInvestor && targetNodeData.userId && sourceNodeData.trilovationId) {
        const investmentValue = parseFloat(investmentAmount);
        
        // Make investment
        const { error: investmentError } = await supabase.rpc('make_investment', {
          p_investor_id: targetNodeData.userId,
          p_trilovation_id: sourceNodeData.trilovationId,
          p_amount: investmentValue
        });

        if (investmentError) throw investmentError;
      }

      onSuccess();
      onOpenChange(false);
    } catch (error) {
      console.error('Error creating connection:', error);
      alert('Failed to create connection. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormDialog
      title={isTicoonToTrilovation ? "Link TiCoon to Trilovation" : "Make Investment"}
      open={isOpen}
      onOpenChange={onOpenChange}
      trigger={<div />} // Empty div as we control the dialog externally
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {isTicoonToTrilovation ? (
          <div>
            <label htmlFor="ownershipPercentage" className="block text-sm font-medium text-gray-700">
              Ownership Percentage
            </label>
            <input
              type="number"
              id="ownershipPercentage"
              value={ownershipPercentage}
              onChange={(e) => setOwnershipPercentage(e.target.value)}
              required
              min="0"
              max="100"
              step="0.01"
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-green-500 focus:ring-green-500"
            />
          </div>
        ) : (
          <div>
            <label htmlFor="investmentAmount" className="block text-sm font-medium text-gray-700">
              Investment Amount ($)
            </label>
            <input
              type="number"
              id="investmentAmount"
              value={investmentAmount}
              onChange={(e) => setInvestmentAmount(e.target.value)}
              required
              min="0"
              max={targetNodeData.capital}
              step="0.01"
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-purple-500 focus:ring-purple-500"
            />
            <p className="mt-1 text-sm text-gray-500">
              Available Capital: ${targetNodeData.capital?.toLocaleString()}
            </p>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting || (isTicoonToTrilovation ? !ownershipPercentage : !investmentAmount)}
          className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
        >
          {isSubmitting ? 'Creating...' : 'Create Connection'}
        </button>
      </form>
    </FormDialog>
  );
} 