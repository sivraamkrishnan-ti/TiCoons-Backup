import { BaseEdge, EdgeProps, getBezierPath } from '@xyflow/react';
import { FormDialog } from './FormDialog';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';

interface TransferFundsFormProps {
  trilovationId: string;
  investorId: string;
  onSuccess?: () => void;
}

interface EdgeData {
  sourceType?: 'ticoon' | 'trilovation' | 'investor';
  targetType?: 'ticoon' | 'trilovation' | 'investor';
  trilovationId?: string;
  investorId?: string;
  userId?: string;
  onSuccess?: () => void;
}

function TransferFundsForm({ trilovationId, investorId, onSuccess }: TransferFundsFormProps) {
  const [amount, setAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    console.log('Submitting transfer:', { trilovationId, investorId, amount });

    try {
      const { data, error } = await supabase.rpc('transfer_funds', {
        p_trilovation_id: trilovationId,
        p_amount: parseFloat(amount),
        p_investor_id: investorId
      });

      console.log('Transfer response:', { data, error });

      if (error) {
        console.error('Transfer error:', error);
        throw error;
      }

      alert('Cash injection successful!');
      onSuccess?.();
      setAmount('');
    } catch (error) {
      console.error('Error injecting cash:', error);
      alert('Failed to inject cash. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  console.log('Rendering TransferFundsForm:', { trilovationId, investorId, amount });

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="amount" className="block text-sm font-medium text-gray-700">
          Amount to Inject ($)
        </label>
        <input
          type="number"
          id="amount"
          value={amount}
          onChange={(e) => {
            console.log('Amount changed:', e.target.value);
            setAmount(e.target.value);
          }}
          required
          min="0"
          step="0.01"
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500"
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting || !amount || parseFloat(amount) <= 0}
        className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
      >
        {isSubmitting ? 'Injecting...' : 'Inject Cash'}
      </button>
    </form>
  );
}

type CustomEdgeProps = EdgeProps & {
  data?: EdgeData;
};

export function CustomEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
}: CustomEdgeProps) {
  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  // Calculate position at 35% of the edge length
  const buttonX = sourceX + (targetX - sourceX) * 0.35;
  const buttonY = sourceY + (targetY - sourceY) * 0.35;

  const isTrilovationToInvestor = data?.sourceType === 'trilovation' && data?.targetType === 'investor';
  const isTicoonToTrilovation = data?.sourceType === 'ticoon' && data?.targetType === 'trilovation';
  const canInjectCash = (isTrilovationToInvestor && data?.investorId) || (isTicoonToTrilovation && data?.userId);

  // Get the appropriate button label based on the edge type
  const buttonLabel = isTicoonToTrilovation ? 'Inject $$ >' : '< Inject $$';

  console.log('Rendering CustomEdge:', { 
    isTrilovationToInvestor,
    isTicoonToTrilovation,
    trilovationId: data?.trilovationId,
    investorId: data?.investorId,
    userId: data?.userId,
    sourceType: data?.sourceType,
    targetType: data?.targetType
  });

  return (
    <>
      <BaseEdge path={edgePath} markerEnd={markerEnd} style={style} />
      {canInjectCash && data?.trilovationId && (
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
              title="Inject Cash"
              trigger={
                <button 
                  className="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors whitespace-nowrap"
                  onClick={() => console.log('Inject Cash button clicked')}
                >
                  {buttonLabel}
                </button>
              }
            >
              <TransferFundsForm 
                trilovationId={data.trilovationId} 
                investorId={isTrilovationToInvestor ? data.investorId! : data.userId!}
                onSuccess={data.onSuccess} 
              />
            </FormDialog>
          </div>
        </foreignObject>
      )}
    </>
  );
} 