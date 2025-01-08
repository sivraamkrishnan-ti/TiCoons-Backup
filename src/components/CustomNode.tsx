import { Handle, Position } from '@xyflow/react';
import { cn } from '@/lib/utils';

interface CustomNodeProps {
  data: {
    type: 'ticoon' | 'trilovation' | 'investor';
    label: string;
    subLabel?: string;
    runway?: number;
    capital?: number;
    totalCash?: number;
    weeklyCost?: number;
    weeklyRevenue?: number;
  };
}

export function CustomNode({ data }: CustomNodeProps) {
  const { type, label, subLabel, runway, capital, totalCash, weeklyCost, weeklyRevenue } = data;
  
  console.log('CustomNode rendering:', { type, label, data });

  return (
    <div
      className={cn(
        'shadow-[0_2px_14px_0_rgba(0,0,0,0.05)] bg-[#f5f3f5] border-[0.5px] p-4 relative',
        type === 'trilovation' ? 'rounded-2xl w-[400px] h-[180px]' : 'rounded-full w-[240px] h-[100px]',
        type === 'ticoon' && 'border-[#1b264f]/10 bg-[hsl(227,49%,97%)]',
        type === 'trilovation' && 'border-[#274690]/10 bg-[hsl(222,57%,97%)]',
        type === 'investor' && 'border-[#576ca8]/10 bg-[hsl(224,32%,97%)]',
        runway === 0 && 'border-2 border-red-500/50',
        runway === 1 && 'border-2 border-amber-500/50'
      )}
    >
      {type === 'trilovation' && totalCash !== undefined && (
        <div className="absolute top-2 right-3 text-xs font-medium text-[#274690]">
          ${totalCash.toLocaleString()}
        </div>
      )}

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
            type="source" 
            position={Position.Right} 
            className="w-2 h-2 !bg-[#576ca8]" 
          />
        </>
      )}
      {type === 'investor' && (
        <Handle 
          type="target" 
          position={Position.Left} 
          className="w-2 h-2 !bg-[#576ca8]" 
        />
      )}

      <div className="h-full flex flex-col">
        <div className="text-center">
          <h3 className={cn(
            'font-semibold truncate',
            type === 'ticoon' && 'text-[#1b264f]',
            type === 'trilovation' && 'text-[#274690]',
            type === 'investor' && 'text-[#576ca8]'
          )}>
            {label}
          </h3>
          
          {subLabel && (
            <p className="text-sm text-[#302b27]/70 mt-1 mb-2 line-clamp-2">{subLabel}</p>
          )}
        </div>
        
        <div className="flex-1" />
        
        <div className="w-full h-px bg-[#302b27]/10 mb-2 flex-shrink-0" />
        
        <div className="flex flex-col items-center gap-1.5">
          {capital && (
            <div className="text-sm text-center">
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
          
          {runway !== undefined && runway !== null && (
            <div className="text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-[#302b27]/70">Runway:</span>{' '}
                <span className={cn(
                  'font-medium',
                  runway === 0 && 'text-red-600',
                  runway === 1 && 'text-red-600',
                  runway > 1 && runway <= 2 && 'text-amber-600',
                  runway > 2 && 'text-emerald-600'
                )}>
                  {runway === 0 ? 'No runway' : `${runway} weeks`}
                </span>
              </div>
              <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                <div 
                  className={cn(
                    'h-full rounded-full transition-all',
                    runway === 0 && 'bg-red-500 w-full opacity-20',
                    runway === 1 && 'bg-red-500',
                    runway > 1 && runway <= 2 && 'bg-amber-500',
                    runway > 2 && 'bg-emerald-500'
                  )}
                  style={{ 
                    width: runway === 0 ? '100%' : `${Math.min((runway / 4) * 100, 100)}%`
                  }}
                />
              </div>
              <div className="w-full h-px bg-[#302b27]/10 mt-2 flex-shrink-0" />
            </div>
          )}

          {type === 'trilovation' && (
            <div className="flex items-center gap-2">
              <button className="text-sm px-2 py-1.5 bg-[#274690]/10 text-[#274690] rounded-md hover:bg-[#274690]/20 transition-colors whitespace-nowrap">
                Record
              </button>
              {weeklyCost !== undefined && (
                <div className="flex items-center gap-1 text-red-500 text-sm">
                  <span>↓</span>
                  <span>${weeklyCost.toLocaleString()}/w</span>
                </div>
              )}
              {weeklyRevenue !== undefined && (
                <div className="flex items-center gap-1 text-emerald-500 text-sm">
                  <span>↑</span>
                  <span>${weeklyRevenue.toLocaleString()}/w</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
} 