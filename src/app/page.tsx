'use client';

import { useEffect, useState, useCallback } from 'react';
import { ReactFlow, Background, Controls, Edge, Node, ReactFlowProvider, Connection } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { CustomNode } from '@/components/CustomNode';
import { CustomEdge } from '@/components/CustomEdge';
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
  dailyCost?: number;
  weeklyRevenue?: number;
  onSuccess?: () => void;
  [key: string]: string | number | boolean | undefined | (() => void);
}

const nodeTypes = {
  custom: CustomNode,
};

const edgeTypes = {
  custom: CustomEdge,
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
  const [isDataLoading, setIsDataLoading] = useState(false);

  useEffect(() => {
    console.log('Home: Auth state changed:', { user, dbUser, loading });
    
    if (!loading && !user) {
      console.log('Home: No user, redirecting to login');
      router.push('/login');
    }
  }, [user, dbUser, loading, router]);

  const calculateRunway = async (trilovationId: string) => {
    const { data } = await supabase.rpc('calculate_runway', {
      trilovation_id: trilovationId
    });
    return data || 0;
  };

  const loadData = useCallback(async () => {
    const authState = {
      hasUser: !!user,
      hasDbUser: !!dbUser,
      loading
    };
    console.log('Page: Running loadData effect, auth state:', authState);

    if (loading) {
      console.log('LoadData: Still loading auth state');
      return;
    }

    if (!user || !dbUser) {
      console.log('LoadData: Missing user data:', { user, dbUser });
      setNodes([]);
      setEdges([]);
      return;
    }

    try {
      setIsDataLoading(true);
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

      // Sort users by capital in descending order
      const ticoons = users
        .filter(u => (u.role === 'ticoon' || u.role === 'both') && u.role !== 'watcher')
        .sort((a, b) => b.capital - a.capital);

      const investors = users
        .filter(u => (u.role === 'investor' || u.role === 'both') && u.role !== 'watcher')
        .sort((a, b) => b.capital - a.capital);

      // Sort trilovations by current_funds in ascending order
      const sortedTrilovations = trilovations.sort((a, b) => a.current_funds - b.current_funds);

      // Create nodes with sorted positions
      const ticoonStartX = 100;
      const trilovationStartX = 500;
      const investorStartX = 1050;
      const startY = 100;
      const ticoonVerticalGap = 150;
      const trilovationVerticalGap = 200;
      const investorVerticalGap = 150;

      // Create nodes
      const newNodes: Node<NodeData>[] = [];
      const newEdges: Edge[] = [];

      // Add TiCoon nodes
      ticoons.forEach((ticoon, index) => {
        newNodes.push({
          id: `ticoon-${ticoon.id}`,
          type: 'custom',
          position: { x: ticoonStartX, y: startY + index * ticoonVerticalGap },
          data: {
            type: 'ticoon',
            label: `👨 ${ticoon.full_name}`,
            capital: ticoon.capital,
            userId: ticoon.id,
            onSuccess: loadData
          }
        });
      });

      // Add Trilovation nodes
      const trilovationPromises = sortedTrilovations.map(async (trilovation, index) => {
        const runway = await calculateRunway(trilovation.id);
        return {
          id: `trilovation-${trilovation.id}`,
          type: 'custom',
          position: { x: trilovationStartX, y: startY + index * trilovationVerticalGap },
          data: {
            type: 'trilovation' as const,
            label: trilovation.name,
            subLabel: trilovation.description || undefined,
            runway,
            totalCash: trilovation.current_funds,
            dailyCost: trilovation.daily_cost,
            trilovationId: trilovation.id,
            onSuccess: loadData
          }
        };
      });

      // Wait for all trilovation nodes to be created
      const trilovationNodes = await Promise.all(trilovationPromises);
      newNodes.push(...trilovationNodes);

      // Add Investor nodes
      investors.forEach((investor, index) => {
        newNodes.push({
          id: `investor-${investor.id}`,
          type: 'custom',
          position: { x: investorStartX, y: startY + index * investorVerticalGap },
          data: {
            type: 'investor',
            label: `💰 ${investor.full_name}`,
            capital: investor.capital,
            userId: investor.id,
            onSuccess: loadData
          }
        });
      });

      // Create edges for TiCoon -> Trilovation connections
      ticoonTrilovations.forEach((tt) => {
        newEdges.push({
          id: `tt-${tt.ticoon_id}-${tt.trilovation_id}`,
          source: `ticoon-${tt.ticoon_id}`,
          target: `trilovation-${tt.trilovation_id}`,
          type: 'custom',
          data: {
            sourceType: 'ticoon',
            targetType: 'trilovation',
            trilovationId: tt.trilovation_id,
            userId: tt.ticoon_id,
            onSuccess: loadData
          },
          style: { 
            stroke: '#1b264f60',
            strokeWidth: 1.5
          }
        });
      });

      // Create edges for Trilovation -> Investor connections
      investments.forEach((investment) => {
        newEdges.push({
          id: `inv-${investment.investor_id}-${investment.trilovation_id}`,
          source: `trilovation-${investment.trilovation_id}`,
          target: `investor-${investment.investor_id}`,
          type: 'custom',
          data: {
            sourceType: 'trilovation',
            targetType: 'investor',
            trilovationId: investment.trilovation_id,
            investorId: investment.investor_id,
            userId: investment.investor_id,
            onSuccess: loadData
          },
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
    } finally {
      setIsDataLoading(false);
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

    // Get the investor ID from the node ID if it's an investor node
    const investorId = targetNode.data.type === 'investor' ? targetNode.id.replace('investor-', '') : 
                      sourceNode.data.type === 'investor' ? sourceNode.id.replace('investor-', '') : 
                      undefined;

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
      sourceNodeData: {
        ...sourceNode.data,
        userId: sourceNode.data.type === 'investor' ? investorId : sourceNode.data.userId
      },
      targetNodeData: {
        ...targetNode.data,
        userId: targetNode.data.type === 'investor' ? investorId : targetNode.data.userId
      }
    });
    setIsConnectionModalOpen(true);
  }, [nodes]);

  if (loading) {
    console.log('Home: Loading...');
    return (
      <div className="h-full w-full flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-gray-900" />
      </div>
    );
  }

  if (!user || !dbUser) {
    console.log('Home: Missing user data, rendering null');
    return null;
  }

  return (
    <div className="flex flex-col h-screen">
      <Header user={dbUser} />
      <main className="flex-1 pt-14">
        {isDataLoading ? (
          <div className="h-full w-full flex items-center justify-center">
            <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-gray-900" />
          </div>
        ) : (
          <ReactFlowProvider>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              fitView
              minZoom={0.2}
              maxZoom={1.5}
              className="bg-slate-50"
              defaultEdgeOptions={{
                type: 'custom'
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
        )}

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