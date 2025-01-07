import { Handle, Position } from '@xyflow/react';
import { cn } from '@/lib/utils';
import { NodeActions } from './NodeActions';

interface CustomNodeProps {
  data: {
    type: 'ticoon' | 'trilovation' | 'investor';
    label: string;
    subLabel?: string;
    runway?: number;
    capital?: number;
    userId?: string;
    trilovationId?: string;
    onSuccess?: () => void;
  };
}

export function CustomNode({ data }: CustomNodeProps) {
  const { type, label, subLabel, runway, capital, userId, trilovationId, onSuccess } = data;

  return (
    <div
      className={cn(
        'min-w-[200px] shadow-lg rounded-lg bg-white border',
        type === 'ticoon' && 'border-[hsl(31,65%,55%)] bg-[hsl(31,30%,97%)]',
        type === 'trilovation' && 'border-[hsl(351,55%,65%)] bg-[hsl(351,30%,97%)]',
        type === 'investor' && 'border-[hsl(271,45%,65%)] bg-[hsl(271,25%,97%)]'
      )}
    >
      {type === 'ticoon' && (
        <Handle 
          type="source" 
          position={Position.Right} 
          className="w-2.5 h-2.5 !bg-[hsl(31,65%,55%)]"
        />
      )}
      {type === 'trilovation' && (
        <>
          <Handle 
            type="target" 
            position={Position.Left} 
            className="w-2.5 h-2.5 !bg-[hsl(351,55%,65%)]"
          />
          <Handle 
            type="target" 
            position={Position.Right} 
            className="w-2.5 h-2.5 !bg-[hsl(271,45%,65%)]"
          />
        </>
      )}
      {type === 'investor' && (
        <Handle 
          type="source" 
          position={Position.Left} 
          className="w-2.5 h-2.5 !bg-[hsl(271,45%,65%)]"
        />
      )}

      <div className="flex flex-col p-4 gap-2">
        <div className="flex flex-col">
          <div className={cn(
            'text-lg font-semibold',
            type === 'ticoon' && 'text-blue-700',
            type === 'trilovation' && 'text-green-700',
            type === 'investor' && 'text-purple-700'
          )}>
            {label}
          </div>
          {subLabel && (
            <div className="text-sm text-gray-600 mt-1">{subLabel}</div>
          )}
          {runway !== undefined && (
            <div className="flex items-center gap-2 mt-2">
              <span className="text-sm text-gray-600">Runway:</span>
              <span className={cn(
                'font-medium',
                runway < 4 ? 'text-red-500' : 'text-green-500'
              )}>
                {runway} weeks
              </span>
            </div>
          )}
          {capital !== undefined && (
            <div className="flex items-center gap-2 mt-2">
              <span className="text-sm text-gray-600">Capital:</span>
              <span className="font-medium text-green-600">
                ${capital.toLocaleString()}
              </span>
            </div>
          )}
        </div>

        {userId && (
          <div className="mt-2">
            <NodeActions
              type={type}
              userId={userId}
              trilovationId={trilovationId}
              capital={capital}
              onSuccess={onSuccess}
            />
          </div>
        )}
      </div>
    </div>
  );
} 