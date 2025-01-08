'use client';

import { useEffect, useState, useCallback } from 'react';
import { ReactFlow, Background, Controls, Edge, Node, ReactFlowProvider, Connection } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { CustomNode } from '@/components/CustomNode';
import { Header } from '@/components/Header';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { ConnectionModal } from '@/components/ConnectionModal';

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
  [key: string]: string | number | boolean | undefined | (() => void); // More specific union type for index signature
}

const nodeTypes = {
  custom: CustomNode,
};

export default function Home() {
  const { user, dbUser, loading } = useAuth();
  const router = useRouter();
  const [nodes, setNodes] = useState<Node<NodeData>[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [pendingConnection, setPendingConnection] = useState<{
    sourceNodeData: NodeData;
    targetNodeData: NodeData;
  } | null>(null);
  const [isConnectionModalOpen, setIsConnectionModalOpen] = useState(false);

  useEffect(() => {
    // Only redirect if we're done loading and there's no user data
    if (!loading && !user) {
      router.push('/login');
      return;
    }
  }, [user, loading, router]);

  const calculateRunway = async (trilovationId: string) => {
    const { data } = await supabase.rpc('calculate_runway', {
      trilovation_id: trilovationId
    });
    return data || 0;
  };

  const loadData = useCallback(async () => {
    if (!user || !dbUser) {
      console.log('LoadData: Missing user data:', { user, dbUser });
      return;
    }
    
    console.log('LoadData: Starting data fetch for user:', { 
      userId: user.id, 
      userRole: dbUser.role 
    });
    
    try {
      // Fetch all data
      const [
        usersResponse,
        trilovationsResponse,
        ticoonTrilovationsResponse,
        investmentsResponse
      ] = await Promise.all([
        supabase.from('users').select('*'),
        supabase.from('trilovations').select('*'),
        supabase.from('ticoon_trilovations').select('*'),
        supabase.from('investments').select('*')
      ]);

      console.log('LoadData: Raw responses:', {
        users: usersResponse,
        trilovations: trilovationsResponse,
        ticoonTrilovations: ticoonTrilovationsResponse,
        investments: investmentsResponse
      });

      // Destructure data and errors
      const { data: users, error: usersError } = usersResponse;
      const { data: trilovations, error: trilovationsError } = trilovationsResponse;
      const { data: ticoonTrilovations, error: ticoonTrilovationsError } = ticoonTrilovationsResponse;
      const { data: investments, error: investmentsError } = investmentsResponse;

      // Check for errors
      if (usersError) console.error('Users fetch error:', usersError);
      if (trilovationsError) console.error('Trilovations fetch error:', trilovationsError);
      if (ticoonTrilovationsError) console.error('TicoonTrilovations fetch error:', ticoonTrilovationsError);
      if (investmentsError) console.error('Investments fetch error:', investmentsError);

      if (!users || !trilovations || !ticoonTrilovations || !investments) {
        console.error('Missing data:', { users, trilovations, ticoonTrilovations, investments });
        return;
      }

      // Calculate node positions
      const ticoonStartX = 100;
      const trilovationStartX = 500;
      const investorStartX = 1050;
      const startY = 100;
      const verticalGap = 200;

      // Create nodes
      const newNodes: Node<NodeData>[] = [];
      const newEdges: Edge[] = [];

      // Add TiCoon nodes
      const ticoons = users.filter(u => u.role === 'ticoon' || u.role === 'both');
      console.log('Filtered TiCoons:', ticoons);
      ticoons.forEach((ticoon, index) => {
        newNodes.push({
          id: `ticoon-${ticoon.id}`,
          type: 'custom',
          position: { x: ticoonStartX, y: startY + index * verticalGap },
          data: {
            type: 'ticoon',
            label: `👨‍💼 ${ticoon.full_name}`,
            capital: ticoon.capital,
            userId: user.id === ticoon.id ? ticoon.id : undefined,
            onSuccess: loadData
          }
        });
      });
      console.log('After adding TiCoon nodes:', newNodes);

      // Add Trilovation nodes with pre-calculated runways
      const runways = await Promise.all(
        trilovations.map(t => calculateRunway(t.id))
      );
      console.log('Calculated runways:', runways);

      trilovations.forEach((trilovation, index) => {
        // Find the TiCoon who owns this Trilovation
        const ownership = ticoonTrilovations.find(tt => tt.trilovation_id === trilovation.id);
        const isOwnedByCurrentUser = ownership?.ticoon_id === user.id;

        newNodes.push({
          id: `trilovation-${trilovation.id}`,
          type: 'custom',
          position: { x: trilovationStartX, y: startY + index * verticalGap },
          data: {
            type: 'trilovation',
            label: `🚀 ${trilovation.name}`,
            subLabel: trilovation.description || undefined,
            runway: runways[index],
            totalCash: trilovation.current_funds,
            weeklyCost: trilovation.weekly_cost,
            weeklyRevenue: trilovation.total_revenue / 52, // Approximating weekly revenue from annual
            userId: isOwnedByCurrentUser ? user.id : undefined,
            trilovationId: trilovation.id,
            onSuccess: loadData
          }
        });
      });
      console.log('After adding Trilovation nodes:', newNodes);

      // Add Investor nodes
      const investors = users.filter(u => u.role === 'investor' || u.role === 'both');
      console.log('Filtered Investors:', investors);
      investors.forEach((investor, index) => {
        newNodes.push({
          id: `investor-${investor.id}`,
          type: 'custom',
          position: { x: investorStartX, y: startY + index * verticalGap },
          data: {
            type: 'investor',
            label: `💰 ${investor.full_name}`,
            capital: investor.capital,
            userId: user.id === investor.id ? investor.id : undefined,
            onSuccess: loadData
          }
        });
      });
      console.log('After adding Investor nodes:', newNodes);

      // Create edges for TiCoon -> Trilovation connections
      ticoonTrilovations.forEach((tt) => {
        newEdges.push({
          id: `tt-${tt.ticoon_id}-${tt.trilovation_id}`,
          source: `ticoon-${tt.ticoon_id}`,
          target: `trilovation-${tt.trilovation_id}`,
          type: 'default',
          style: { 
            stroke: '#1b264f60',
            strokeWidth: 1.5
          }
        });
      });

      // Create edges for Investor -> Trilovation connections
      investments.forEach((investment) => {
        newEdges.push({
          id: `inv-${investment.investor_id}-${investment.trilovation_id}`,
          source: `trilovation-${investment.trilovation_id}`,
          target: `investor-${investment.investor_id}`,
          type: 'default',
          style: { 
            stroke: '#576ca8',
            strokeWidth: 1,
            strokeDasharray: '6,4'
          }
        });
      });

      setNodes(newNodes);
      setEdges(newEdges);
    } catch (error) {
      console.error('LoadData: Unexpected error:', error);
    }
  }, [user, dbUser]);

  useEffect(() => {
    console.log('Page: Running loadData effect, auth state:', { 
      hasUser: !!user, 
      hasDbUser: !!dbUser, 
      loading 
    });
    loadData();
  }, [loadData, user, dbUser]);

  useEffect(() => {
    console.log('Current nodes and edges:', { nodes, edges });
  }, [nodes, edges]);

  const onConnect = useCallback((connection: Connection) => {
    // Extract node types from the connection
    const sourceNode = nodes.find(n => n.id === connection.source);
    const targetNode = nodes.find(n => n.id === connection.target);
    
    if (!sourceNode || !targetNode) return;

    // Only allow valid connections
    const isValidConnection = (
      // TiCoon -> Trilovation
      (sourceNode.data.type === 'ticoon' && targetNode.data.type === 'trilovation') ||
      // Trilovation -> Investor
      (sourceNode.data.type === 'trilovation' && targetNode.data.type === 'investor')
    );

    if (!isValidConnection) return;

    // Store the connection details and open the modal
    setPendingConnection({
      sourceNodeData: sourceNode.data,
      targetNodeData: targetNode.data
    });
    setIsConnectionModalOpen(true);
  }, [nodes]);

  if (loading) {
    return (
      <div className="h-full w-full flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-gray-900" />
      </div>
    );
  }

  if (!user || !dbUser) {
    return null;
  }

  return (
    <div className="flex flex-col h-screen">
      <Header user={dbUser} />
      <main className="flex-1 pt-14">
        <ReactFlowProvider>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            minZoom={0.2}
            maxZoom={1.5}
            className="bg-slate-50"
            defaultEdgeOptions={{
              type: 'default'
            }}
            onConnect={onConnect}
            fitViewOptions={{
              padding: 0.2,
              includeHiddenNodes: true
            }}
            defaultViewport={{
              x: 0,
              y: 0,
              zoom: 0.8
            }}
          />
          <Background />
          <Controls />
        </ReactFlowProvider>

        {pendingConnection && (
          <ConnectionModal
            sourceNodeData={pendingConnection.sourceNodeData}
            targetNodeData={pendingConnection.targetNodeData}
            isOpen={isConnectionModalOpen}
            onOpenChange={setIsConnectionModalOpen}
            onSuccess={loadData}
          />
        )}
      </main>
    </div>
  );
}