import { Plus, DollarSign, TrendingUp } from 'lucide-react';
import { FormDialog } from './FormDialog';
import { AddTrilovation } from './AddTrilovation';
import { MakeInvestment } from './MakeInvestment';
import { RecordRevenue } from './RecordRevenue';

interface NodeActionsProps {
  type: 'ticoon' | 'trilovation' | 'investor';
  userId?: string;
  trilovationId?: string;
  capital?: number;
  onSuccess?: () => void;
}

export function NodeActions({ type, userId, trilovationId, capital, onSuccess }: NodeActionsProps) {
  if (!userId) return null;

  switch (type) {
    case 'ticoon':
      return (
        <FormDialog
          title="Create New Trilovation"
          trigger={
            <button className="flex items-center gap-2 px-3 py-1 text-sm bg-blue-100 text-blue-700 rounded-md hover:bg-blue-200">
              <Plus className="h-4 w-4" />
              New Trilovation
            </button>
          }
        >
          <AddTrilovation ticoonId={userId} onSuccess={onSuccess} />
        </FormDialog>
      );

    case 'trilovation':
      if (!trilovationId) return null;
      return (
        <FormDialog
          title="Record Revenue"
          trigger={
            <button className="flex items-center gap-2 px-3 py-1 text-sm bg-green-100 text-green-700 rounded-md hover:bg-green-200">
              <TrendingUp className="h-4 w-4" />
              Record Revenue
            </button>
          }
        >
          <RecordRevenue trilovationId={trilovationId} onSuccess={onSuccess} />
        </FormDialog>
      );

    case 'investor':
      if (!trilovationId || capital === undefined) return null;
      return (
        <FormDialog
          title="Make Investment"
          trigger={
            <button className="flex items-center gap-2 px-3 py-1 text-sm bg-purple-100 text-purple-700 rounded-md hover:bg-purple-200">
              <DollarSign className="h-4 w-4" />
              Invest
            </button>
          }
        >
          <MakeInvestment
            investorId={userId}
            trilovationId={trilovationId}
            investorCapital={capital}
            onSuccess={onSuccess}
          />
        </FormDialog>
      );

    default:
      return null;
  }
} 