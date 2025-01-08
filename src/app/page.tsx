'use client';

import { useEffect, useState, useCallback } from 'react';
import { ReactFlow, Background, Controls, Edge, Node, ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { CustomNode } from '@/components/CustomNode';
import { Header } from '@/components/Header';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';

const nodeTypes = {
  custom: CustomNode,
};

export default function Home() {
  const { user, dbUser, loading } = useAuth();
  const router = useRouter();
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);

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
    if (!user) return;
    
    console.log('Loading data...');
    // Fetch all data
    const [
      { data: users, error: usersError },
      { data: trilovations },
      { data: ticoonTrilovations },
      { data: investments }
    ] = await Promise.all([
      supabase.from('users').select('*'),
      supabase.from('trilovations').select('*'),
      supabase.from('ticoon_trilovations').select('*'),
      supabase.from('investments').select('*')
    ]);

    console.log('Raw data fetched:', { 
      users,
      usersError,
      trilovations, 
      ticoonTrilovations, 
      investments 
    });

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
    const newNodes: Node[] = [];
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
  }, [user]);

  useEffect(() => {
    loadData();

    // Set up real-time subscriptions with typed payloads
    const trilovationsSubscription = supabase
      .channel('trilovations-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'trilovations' },
        (payload) => {
          console.log('Trilovation change detected:', payload);
          loadData();
        }
      )
      .subscribe((status) => {
        console.log('Trilovations subscription status:', status);
      });

    const investmentsSubscription = supabase
      .channel('investments-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'investments' },
        (payload) => {
          console.log('Investment change detected:', payload);
          loadData();
        }
      )
      .subscribe((status) => {
        console.log('Investments subscription status:', status);
      });

    const ticoonTrilovationsSubscription = supabase
      .channel('ticoon-trilovations-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ticoon_trilovations' },
        (payload) => {
          console.log('TiCoon-Trilovation change detected:', payload);
          loadData();
        }
      )
      .subscribe((status) => {
        console.log('TiCoon-Trilovations subscription status:', status);
      });

    const revenueEntriesSubscription = supabase
      .channel('revenue-entries-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'revenue_entries' },
        (payload) => {
          console.log('Revenue entry change detected:', payload);
          loadData();
        }
      )
      .subscribe((status) => {
        console.log('Revenue entries subscription status:', status);
      });

    return () => {
      console.log('Cleaning up subscriptions...');
      trilovationsSubscription.unsubscribe();
      investmentsSubscription.unsubscribe();
      ticoonTrilovationsSubscription.unsubscribe();
      revenueEntriesSubscription.unsubscribe();
    };
  }, [loadData]);

  useEffect(() => {
    console.log('Current nodes and edges:', { nodes, edges });
  }, [nodes, edges]);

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
            fitViewOptions={{
              padding: 0.2,
              includeHiddenNodes: true
            }}
            defaultViewport={{
              x: 0,
              y: 0,
              zoom: 0.8
            }}
          >
            <Background />
            <Controls />
          </ReactFlow>
        </ReactFlowProvider>
      </main>
    </div>
  );
}