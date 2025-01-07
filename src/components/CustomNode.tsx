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
  
  console.log('CustomNode rendering:', { type, label, data });

  return (
    <div
      className={cn(
        'min-w-[200px] shadow-sm rounded-lg bg-[#f5f3f5] border p-4',
        type === 'ticoon' && 'border-[#1b264f] bg-[hsl(227,49%,97%)]',
        type === 'trilovation' && 'border-[#274690] bg-[hsl(222,57%,97%)]',
        type === 'investor' && 'border-[#576ca8] bg-[hsl(224,32%,97%)]'
      )}
    >
      {type === 'ticoon' && (
        <Handle 
          type="source" 
          position={Position.Right} 
          className="w-2 h-2 !bg-[#1b264f]"
        />
      )}
      {type === 'trilovation' && (
        <>
          <Handle 
            type="target" 
            position={Position.Left} 
            className="w-2 h-2 !bg-[#274690]" 
          />
          <Handle 
            type="target" 
            position={Position.Right} 
            className="w-2 h-2 !bg-[#576ca8]" 
          />
        </>
      )}
      {type === 'investor' && (
        <Handle 
          type="source" 
          position={Position.Left} 
          className="w-2 h-2 !bg-[#576ca8]" 
        />
      )}

      <div className="space-y-2">
        <h3 className={cn(
          'font-semibold',
          type === 'ticoon' && 'text-[#1b264f]',
          type === 'trilovation' && 'text-[#274690]',
          type === 'investor' && 'text-[#576ca8]'
        )}>
          {label}
        </h3>
        
        {subLabel && (
          <p className="text-sm text-[#302b27]/70">{subLabel}</p>
        )}
        
        {capital && (
          <div className="text-sm">
            <span className="text-[#302b27]/70">Capital:</span>{' '}
            <span className={cn(
              'font-medium',
              type === 'ticoon' && 'text-[#1b264f]',
              type === 'trilovation' && 'text-[#274690]',
              type === 'investor' && 'text-[#576ca8]'
            )}>
              ${capital.toLocaleString()}
            </span>
          </div>
        )}
        
        {runway && (
          <div className="text-sm">
            <span className="text-[#302b27]/70">Runway:</span>{' '}
            <span className={cn(
              'font-medium',
              type === 'trilovation' && 'text-[#274690]'
            )}>
              {runway} weeks
            </span>
          </div>
        )}

        {userId && type === 'ticoon' && (
          <button className="mt-2 text-sm px-3 py-1.5 bg-[#1b264f]/10 text-[#1b264f] rounded-md hover:bg-[#1b264f]/20 transition-colors">
            + New Trilovation
          </button>
        )}
        
        {type === 'trilovation' && (
          <button className="mt-2 text-sm px-3 py-1.5 bg-[#274690]/10 text-[#274690] rounded-md hover:bg-[#274690]/20 transition-colors">
            Record Revenue
          </button>
        )}
      </div>
    </div>
  );
} 