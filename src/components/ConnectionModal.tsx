import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { FormDialog } from './FormDialog';
import { useToast } from '@/lib/toast-context';
import { handleError } from '@/lib/handle-error';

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
  const { showToast } = useToast();

  // Check for trilovation in either source or target
  const trilovationNode = sourceNodeData.type === 'trilovation' ? sourceNodeData : targetNodeData.type === 'trilovation' ? targetNodeData : null;
  const otherNode = sourceNodeData.type === 'trilovation' ? targetNodeData : sourceNodeData;

  // Get the investor node if this is an investor connection
  const investorNode = otherNode.type === 'investor' ? otherNode : 
                      trilovationNode?.type === 'investor' ? trilovationNode : null;

  // Get the ticoon node if this is a ticoon connection
  const ticoonNode = otherNode.type === 'ticoon' ? otherNode :
                    trilovationNode?.type === 'ticoon' ? trilovationNode : null;

  console.log('Raw Node Data:', {
    sourceNodeData,
    targetNodeData
  });

  console.log('Connection Modal State:', {
    sourceNode: {
      type: sourceNodeData.type,
      userId: sourceNodeData.userId,
      trilovationId: sourceNodeData.trilovationId
    },
    targetNode: {
      type: targetNodeData.type,
      userId: targetNodeData.userId,
      trilovationId: targetNodeData.trilovationId
    },
    trilovationNode: trilovationNode ? {
      type: trilovationNode.type,
      trilovationId: trilovationNode.trilovationId,
      userId: trilovationNode.userId
    } : null,
    otherNode: {
      type: otherNode.type,
      userId: otherNode.userId
    },
    investorNode: investorNode ? {
      type: investorNode.type,
      userId: investorNode.userId
    } : null,
    ticoonNode: ticoonNode ? {
      type: ticoonNode.type,
      userId: ticoonNode.userId
    } : null
  });

  // Fix connection type checks
  const isTicoonToTrilovation = Boolean(ticoonNode && trilovationNode?.trilovationId);
  const isInvestorToTrilovation = Boolean(investorNode && trilovationNode?.trilovationId);

  // Get the correct user ID based on the node type
  const userId = isInvestorToTrilovation ? investorNode?.userId :
                isTicoonToTrilovation ? ticoonNode?.userId :
                undefined;

  console.log('Connection Types:', {
    isTicoonToTrilovation,
    isInvestorToTrilovation,
    userId,
    trilovationId: trilovationNode?.trilovationId,
    investorNodeId: investorNode?.userId,
    ticoonNodeId: ticoonNode?.userId
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    if (!userId || !trilovationNode?.trilovationId) {
      console.error('Missing required IDs:', { userId, trilovationId: trilovationNode?.trilovationId });
      showToast({
        title: 'Error',
        description: 'Missing required connection information. Please try again.',
        variant: 'destructive'
      });
      setIsSubmitting(false);
      return;
    }

    try {
      if (isTicoonToTrilovation) {
        console.log('Attempting TiCoon-Trilovation connection');
        // Create TiCoon-Trilovation relationship
        const { error: relationshipError } = await supabase
          .from('ticoon_trilovations')
          .insert({
            ticoon_id: userId,
            trilovation_id: trilovationNode.trilovationId,
            ownership_percentage: parseFloat(ownershipPercentage)
          });

        console.log('TiCoon connection result:', { error: relationshipError });
        if (relationshipError) throw relationshipError;
      } else if (isInvestorToTrilovation) {
        console.log('Attempting Investment connection');
        const investmentValue = parseFloat(investmentAmount);
        
        console.log('Making investment:', {
          investorId: userId,
          trilovationId: trilovationNode.trilovationId,
          amount: investmentValue
        });
        
        // Make investment
        const { error: investmentError } = await supabase.rpc('make_investment', {
          p_investor_id: userId,
          p_trilovation_id: trilovationNode.trilovationId,
          p_amount: investmentValue
        });

        console.log('Investment result:', { error: investmentError });

        if (investmentError) throw investmentError;
      } else {
        console.log('No valid connection type matched:', {
          isTicoonToTrilovation,
          isInvestorToTrilovation,
          userId,
          trilovationId: trilovationNode?.trilovationId
        });
        throw new Error('Invalid connection type');
      }

      showToast({
        title: 'Success',
        description: isTicoonToTrilovation 
          ? 'TiCoon connected to Trilovation successfully' 
          : 'Investment made successfully',
        variant: 'default'
      });
      onSuccess();
      onOpenChange(false);
    } catch (error) {
      console.error('Error creating connection:', error);
      showToast(handleError(error));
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