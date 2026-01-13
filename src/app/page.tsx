"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Edge,
  Node,
  ReactFlowProvider,
  Connection,
  Viewport,
  applyNodeChanges,
  applyEdgeChanges,
  NodeChange,
  EdgeChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { CustomNode } from "@/components/CustomNode";
import { CustomEdge } from "@/components/CustomEdge";
import { Header } from "@/components/Header";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useProfile } from "@/lib/hooks/useProfile";
import { FilterPanel } from "@/components/FilterPanel";
import { usePostHog } from "posthog-js/react";
import { useToast } from "@/lib/toast-context";
import { handleError } from "@/lib/handle-error";
import type { Database } from "@/lib/database.types";
import { FloatingActionButton } from "@/components/FloatingActionButton";
import { AddTrilovationModal } from "@/components/AddTrilovationModal";

interface NodeData {
  type: "ticoon" | "trilovation" | "investor";
  userId?: string;
  trilovationId?: string;
  capital?: number;
  label: string;
  subLabel?: string;
  runway?: number;
  totalCash?: number;
  dailyCost?: number;
  weeklyRevenue?: number;
  status?: string;
  ceoName?: string;
  onSuccess?: () => void;
  isSelected?: boolean;
  isRelated?: boolean;
  isCEO?: boolean;
  [key: string]: string | number | boolean | undefined | (() => void);
}

const nodeTypes = {
  custom: CustomNode,
};

const edgeTypes = {
  custom: CustomEdge,
};

export default function Home() {
  const { user, loading: authLoading } = useAuth();
  const { dbUser, loading: profileLoading } = useProfile();
  const posthog = usePostHog();
  const { showToast } = useToast();
  const [nodes, setNodes] = useState<Node<NodeData>[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [viewport, setViewport] = useState<Viewport>({
    x: 0,
    y: 0,
    zoom: 0.8,
  });
  const [isDataLoading, setIsDataLoading] = useState(false);
  const hasLoadedRef = useRef(false);
  const loadDataRef = useRef<(() => Promise<void>) | null>(null);
  const lastLoadTimeRef = useRef<number>(0);
  const subscriptionsRef = useRef<{
    users?: ReturnType<typeof supabase.channel>;
    trilovations?: ReturnType<typeof supabase.channel>;
    ticoonTrilovations?: ReturnType<typeof supabase.channel>;
    investments?: ReturnType<typeof supabase.channel>;
  }>({});
  const [statusFilter, setStatusFilter] = useState<string | null>("ACTIVE");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  console.log("[DEBUG] Component rendered:", {
    hasUser: !!user,
    hasDbUser: !!dbUser,
    authLoading,
    profileLoading,
    subscriptionsExist: !!subscriptionsRef.current.users,
  });

  const calculateRunway = async (trilovationId: string) => {
    const { data } = await supabase.rpc("calculate_runway_weekdays", {
      trilovation_id: trilovationId,
    });
    return data || 0;
  };

  const loadData = useCallback(async () => {
    // Prevent multiple loads within 1 second
    const now = Date.now();
    if (now - lastLoadTimeRef.current < 1000) {
      console.log("[DEBUG] Skipping loadData - called too frequently");
      return;
    }

    console.log("[DEBUG] loadData called:", {
      hasUser: !!user,
      hasDbUser: !!dbUser,
      statusFilter: statusFilter,
      timeSinceLastLoad: now - lastLoadTimeRef.current,
      stackTrace: new Error().stack,
    });

    if (!user || !dbUser) {
      console.log("[DEBUG] loadData aborted - missing user data");
      return;
    }

    lastLoadTimeRef.current = now;
    try {
      console.log(
        "LoadData: Fetching data... Current status filter:",
        statusFilter
      );
      setIsDataLoading(true);
      // Fetch all data
      const [
        usersResponse,
        trilovationsResponse,
        ticoonTrilovationsResponse,
        investmentsResponse,
      ] = await Promise.all([
        supabase
          .from("users")
          .select("*")
          .returns<Database["public"]["Tables"]["users"]["Row"][]>(),
        supabase
          .from("trilovations")
          .select("*, ceo_id")
          .returns<Database["public"]["Tables"]["trilovations"]["Row"][]>(),
        supabase
          .from("ticoon_trilovations")
          .select("*", {
            count: "exact",
            head: false, // Don't return 406 for empty results
          })
          .returns<
            Database["public"]["Tables"]["ticoon_trilovations"]["Row"][]
          >(),
        supabase
          .from("investments")
          .select("*", {
            count: "exact",
            head: false, // Don't return 406 for empty results
          })
          .returns<Database["public"]["Tables"]["investments"]["Row"][]>(),
      ]);

      console.log("LoadData: Raw responses:", {
        users: usersResponse,
        trilovations: trilovationsResponse,
        ticoonTrilovations: ticoonTrilovationsResponse,
        investments: investmentsResponse,
      });

      // Destructure data and errors
      const { data: users, error: usersError } = usersResponse;
      const { data: trilovations, error: trilovationsError } =
        trilovationsResponse;
      const { data: ticoonTrilovations, error: ticoonTrilovationsError } =
        ticoonTrilovationsResponse;
      const { data: investments, error: investmentsError } =
        investmentsResponse;

      // Check for errors
      if (usersError) console.error("Users fetch error:", usersError);
      if (trilovationsError)
        console.error("Trilovations fetch error:", trilovationsError);
      if (ticoonTrilovationsError)
        console.error(
          "TicoonTrilovations fetch error:",
          ticoonTrilovationsError
        );
      if (investmentsError)
        console.error("Investments fetch error:", investmentsError);

      if (!users || !trilovations || !ticoonTrilovations || !investments) {
        console.error("Missing data:", {
          users,
          trilovations,
          ticoonTrilovations,
          investments,
        });
        return;
      }

      console.log("LoadData: Processing data...", {
        usersCount: users.length,
        trilovationsCount: trilovations.length,
        ticoonTrilovationsCount: ticoonTrilovations.length,
        investmentsCount: investments.length,
      });

      // Filter trilovations based on status if filter is active
      let filteredTrilovations = trilovations;
      if (statusFilter) {
        console.log("Filtering trilovations by status:", statusFilter);
        console.log("Before filter:", trilovations.length);
        filteredTrilovations = trilovations.filter((t) => {
          const matches = t.status === statusFilter;
          console.log(
            `Trilovation ${t.name} status: ${t.status}, matches filter: ${matches}`
          );
          return matches;
        });
        console.log("After filter:", filteredTrilovations.length);
      }

      // Sort users by capital in descending order
      const ticoons = users
        .filter((u) => u.role === "ticoon" || u.role === "both")
        .sort((a, b) => b.capital - a.capital);

      const investors = users
        .filter((u) => u.role === "investor" || u.role === "both")
        .sort((a, b) => b.capital - a.capital);

      console.log("LoadData: Filtered users:", {
        ticoonsCount: ticoons.length,
        investorsCount: investors.length,
      });

      // Sort trilovations with user's linked trilovations first, then alphabetically
      const userLinkedTrilovationIds = new Set(
        ticoonTrilovations
          .filter((tt) => tt.ticoon_id === dbUser.id)
          .map((tt) => tt.trilovation_id)
      );

      const sortedTrilovations = filteredTrilovations.sort((a, b) => {
        const aIsUserLinked = userLinkedTrilovationIds.has(a.id);
        const bIsUserLinked = userLinkedTrilovationIds.has(b.id);

        // Primary sort: user's trilovations first
        if (aIsUserLinked && !bIsUserLinked) return -1;
        if (!aIsUserLinked && bIsUserLinked) return 1;

        // Secondary sort: alphabetical by name
        return a.name.localeCompare(b.name);
      });

      // Create nodes with sorted positions
      const ticoonStartX = 100;
      const trilovationStartX = 700;
      const investorStartX = 1300;
      const startY = 100;
      const ticoonVerticalGap = 75;
      const trilovationVerticalGap = 250;
      const investorVerticalGap = 150;

      // Create nodes
      const newNodes: Node<NodeData>[] = [];
      const newEdges: Edge[] = [];

      // Add TiCoon nodes
      ticoons.forEach((ticoon, index) => {
        // Check if this TiCoon is CEO of any of the filtered trilovations
        const isCEO = filteredTrilovations.some((trilovation) => {
          const ceoRelationship = ticoonTrilovations.find(
            (tt) => tt.id === trilovation.ceo_id
          );
          return ceoRelationship?.ticoon_id === ticoon.id;
        });

        newNodes.push({
          id: `ticoon-${ticoon.id}`,
          type: "custom",
          position: { x: ticoonStartX, y: startY + index * ticoonVerticalGap },
          data: {
            type: "ticoon",
            label: `👨 ${ticoon.full_name}`,
            capital: ticoon.capital,
            userId: ticoon.id,
            isCEO,
            onSuccess: loadData,
          },
        });
      });

      console.log("LoadData: Created ticoon nodes:", newNodes.length);

      // Add Trilovation nodes
      const trilovationPromises = sortedTrilovations.map(
        async (trilovation, index) => {
          console.log(
            "LoadData: Calculating runway for trilovation:",
            trilovation.id
          );
          const runway = await calculateRunway(trilovation.id);
          console.log("LoadData: Runway calculated:", {
            trilovationId: trilovation.id,
            runway,
          });

          // Get CEO information for this trilovation
          let ceoName = undefined;
          if (trilovation.ceo_id) {
            const ceoRelationship = ticoonTrilovations.find(
              (tt) => tt.id === trilovation.ceo_id
            );
            if (ceoRelationship) {
              const ceoUser = users.find(
                (u) => u.id === ceoRelationship.ticoon_id
              );
              ceoName = ceoUser?.full_name;
            }
          }

          return {
            id: `trilovation-${trilovation.id}`,
            type: "custom",
            position: {
              x: trilovationStartX,
              y: startY + index * trilovationVerticalGap,
            },
            data: {
              type: "trilovation" as const,
              label: trilovation.name,
              subLabel: trilovation.description || undefined,
              runway,
              totalCash: trilovation.current_funds,
              dailyCost: trilovation.daily_cost,
              trilovationId: trilovation.id,
              status: trilovation.status,
              ceoName,
              onSuccess: loadData,
            },
          };
        }
      );

      // Wait for all trilovation nodes to be created
      const trilovationNodes = await Promise.all(trilovationPromises);
      newNodes.push(...trilovationNodes);

      console.log(
        "LoadData: Created trilovation nodes:",
        trilovationNodes.length
      );

      // Add Investor nodes
      investors.forEach((investor, index) => {
        newNodes.push({
          id: `investor-${investor.id}`,
          type: "custom",
          position: {
            x: investorStartX,
            y: startY + index * investorVerticalGap,
          },
          data: {
            type: "investor",
            label: `💰 ${investor.full_name}`,
            capital: investor.capital,
            userId: investor.id,
            onSuccess: loadData,
          },
        });
      });

      // Create edges for TiCoon -> Trilovation connections
      ticoonTrilovations.forEach((tt) => {
        // Only create edges for filtered trilovations
        const trilovation = filteredTrilovations.find(
          (t) => t.id === tt.trilovation_id
        );

        if (!trilovation) {
          // Skip this edge if the trilovation is not in the filtered list
          return;
        }

        // Find the trilovation node to get its name
        const trilovationNode = newNodes.find(
          (n) => n.id === `trilovation-${tt.trilovation_id}`
        );

        // Check if this relationship represents a CEO connection
        const isCEOEdge = trilovation?.ceo_id === tt.id;

        newEdges.push({
          id: `tt-${tt.ticoon_id}-${tt.trilovation_id}`,
          source: `ticoon-${tt.ticoon_id}`,
          target: `trilovation-${tt.trilovation_id}`,
          type: "custom",
          data: {
            sourceType: "ticoon",
            targetType: "trilovation",
            trilovationId: tt.trilovation_id,
            trilovationName: trilovationNode?.data.label,
            userId: tt.ticoon_id,
            isCEOEdge,
            onSuccess: loadData,
          },
          style: isCEOEdge
            ? {
                stroke: "#ffd700", // Golden color for CEO connections
                strokeWidth: 2,
                strokeDasharray: "8,4",
              }
            : {
                stroke: "#576ca8",
                strokeWidth: 1.5,
              },
        });
      });

      // Create edges for Trilovation -> Investor connections
      investments.forEach((investment) => {
        // Only create edges for filtered trilovations
        const trilovation = filteredTrilovations.find(
          (t) => t.id === investment.trilovation_id
        );

        if (!trilovation) {
          // Skip this edge if the trilovation is not in the filtered list
          return;
        }

        // Find the trilovation node to get its name
        const trilovationNode = newNodes.find(
          (n) => n.id === `trilovation-${investment.trilovation_id}`
        );
        newEdges.push({
          id: `inv-${investment.investor_id}-${investment.trilovation_id}-${investment.id}`,
          source: `trilovation-${investment.trilovation_id}`,
          target: `investor-${investment.investor_id}`,
          type: "custom",
          data: {
            sourceType: "trilovation",
            targetType: "investor",
            trilovationId: investment.trilovation_id,
            trilovationName: trilovationNode?.data.label,
            userId: investment.investor_id,
            onSuccess: loadData,
          },
          style: {
            stroke: "#576ca8",
            strokeWidth: 1,
            strokeDasharray: "6,4",
          },
        });
      });

      setNodes(newNodes);
      setEdges(newEdges);

      console.log("LoadData: Final results:", {
        totalTrilovations: trilovations.length,
        filteredTrilovations: filteredTrilovations.length,
        totalNodes: newNodes.length,
        totalEdges: newEdges.length,
        currentFilter: statusFilter,
      });
    } catch (error) {
      console.error("LoadData: Unexpected error:", error);
    } finally {
      setIsDataLoading(false);
    }
  }, [user, dbUser, statusFilter]);

  // Keep loadDataRef in sync with latest loadData function
  useEffect(() => {
    loadDataRef.current = loadData;
  }, [loadData]);

  // Trigger loadData when statusFilter changes
  useEffect(() => {
    if (user && dbUser && hasLoadedRef.current) {
      console.log("StatusFilter changed, reloading data:", statusFilter);
      loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  // Extract subscription setup to a separate function
  const setupSubscriptions = useCallback(() => {
    if (subscriptionsRef.current.users) {
      Object.values(subscriptionsRef.current).forEach((subscription) => {
        subscription?.unsubscribe();
      });
      subscriptionsRef.current = {};
    }

    const handleDataChange = (payload: {
      new: Record<string, unknown>;
      old: Record<string, unknown>;
      eventType: "INSERT" | "UPDATE" | "DELETE";
      table: string;
    }) => {
      // Skip if no changes between old and new
      if (
        payload.eventType === "UPDATE" &&
        JSON.stringify(payload.new) === JSON.stringify(payload.old)
      ) {
        return;
      }

      // Show a toast with a reload button
      showToast({
        title: "Data Updated",
        description:
          "The data has changed. Click reload to see the latest updates.",
        variant: "default",
        action: (
          <button
            onClick={() => loadData()}
            className="bg-blue-500 hover:bg-blue-600 text-white px-3 py-1 rounded text-sm font-medium"
          >
            Reload
          </button>
        ),
      });
    };

    // Subscribe to all relevant tables
    const usersChannel = supabase.channel("users-changes");
    const trilovationsChannel = supabase.channel("trilovations-changes");
    const ticoonTrilovationsChannel = supabase.channel(
      "ticoon-trilovations-changes"
    );
    const investmentsChannel = supabase.channel("investments-changes");

    // Set up listeners before subscribing
    usersChannel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "users" },
      (payload) => handleDataChange({ ...payload, table: "users" })
    );

    trilovationsChannel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "trilovations" },
      (payload) => handleDataChange({ ...payload, table: "trilovations" })
    );

    ticoonTrilovationsChannel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "ticoon_trilovations" },
      (payload) =>
        handleDataChange({ ...payload, table: "ticoon_trilovations" })
    );

    investmentsChannel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "investments" },
      (payload) => handleDataChange({ ...payload, table: "investments" })
    );

    // Subscribe to all channels
    Promise.all([
      usersChannel.subscribe(),
      trilovationsChannel.subscribe(),
      ticoonTrilovationsChannel.subscribe(),
      investmentsChannel.subscribe(),
    ]).catch((error) => {
      console.error("Error subscribing to channels:", error);
    });

    // Store references
    subscriptionsRef.current = {
      users: usersChannel,
      trilovations: trilovationsChannel,
      ticoonTrilovations: ticoonTrilovationsChannel,
      investments: investmentsChannel,
    };

    return () => {
      // Only cleanup when truly navigating away
      if (window.location.pathname !== "/") {
        Object.values(subscriptionsRef.current).forEach((subscription) => {
          subscription?.unsubscribe();
        });
        subscriptionsRef.current = {};
      }
    };
  }, [showToast, loadData]);

  // One-time data load when auth is ready
  useEffect(() => {
    if (
      !hasLoadedRef.current &&
      !authLoading &&
      !profileLoading &&
      user &&
      dbUser
    ) {
      hasLoadedRef.current = true;
      loadData();
      // Set up subscriptions after initial load
      setupSubscriptions();
    }
  }, [authLoading, profileLoading, user, dbUser, loadData, setupSubscriptions]);

  // Add cleanup for subscriptions
  useEffect(() => {
    return () => {
      Object.values(subscriptionsRef.current).forEach((subscription) => {
        subscription?.unsubscribe();
      });
      subscriptionsRef.current = {};
    };
  }, []);

  const onConnect = useCallback(
    async (connection: Connection) => {
      const sourceNode = nodes.find((n) => n.id === connection.source);
      const targetNode = nodes.find((n) => n.id === connection.target);

      if (!sourceNode || !targetNode) return;

      // Track connection attempt
      posthog.capture("connection_attempt", {
        sourceType: sourceNode.data.type,
        targetType: targetNode.data.type,
        sourceLabel: sourceNode.data.label,
        targetLabel: targetNode.data.label,
      });

      // Only allow valid connections
      const isValidConnection =
        // TiCoon -> Trilovation
        (sourceNode.data.type === "ticoon" &&
          targetNode.data.type === "trilovation") ||
        // Trilovation -> Investor
        (sourceNode.data.type === "trilovation" &&
          targetNode.data.type === "investor");

      if (!isValidConnection) {
        showToast(
          handleError(
            new Error(
              "Only TiCoon -> Trilovation and Trilovation -> Investor connections are allowed."
            )
          )
        );
        return;
      }

      // Verify node ownership (admins can connect anyone)
      const isAdmin = dbUser?.role === "admin";

      if (
        sourceNode.data.type === "ticoon" &&
        sourceNode.data.userId !== user?.id &&
        !isAdmin
      ) {
        showToast(
          handleError(new Error("You can only connect your own TiCoon node."))
        );
        return;
      }

      if (
        targetNode.data.type === "investor" &&
        targetNode.data.userId !== user?.id &&
        !isAdmin
      ) {
        showToast(
          handleError(new Error("You can only connect your own Investor node."))
        );
        return;
      }

      try {
        if (
          sourceNode.data.type === "ticoon" &&
          targetNode.data.type === "trilovation"
        ) {
          if (!sourceNode.data.userId || !targetNode.data.trilovationId) {
            throw new Error("Missing required IDs for connection");
          }
          // Create TiCoon-Trilovation relationship
          const { error: relationshipError } = await supabase
            .from("ticoon_trilovations")
            .insert({
              ticoon_id: sourceNode.data.userId!,
              trilovation_id: targetNode.data.trilovationId!,
            } satisfies Database["public"]["Tables"]["ticoon_trilovations"]["Insert"]);

          if (relationshipError) throw relationshipError;

          showToast({
            title: "Success",
            description: "TiCoon connected to Trilovation successfully",
            variant: "default",
          });
        } else if (
          sourceNode.data.type === "trilovation" &&
          targetNode.data.type === "investor"
        ) {
          // Make investment with 0 amount
          const { error: investmentError } = await supabase.rpc(
            "make_investment",
            {
              p_investor_id: targetNode.data.userId!,
              p_trilovation_id: sourceNode.data.trilovationId!,
              p_amount: 0,
            }
          );

          if (investmentError) throw investmentError;

          showToast({
            title: "Success",
            description: "Investment connection created successfully",
            variant: "default",
          });
        }

        // Reload data after successful connection
        loadData();
      } catch (error) {
        console.error("Error creating connection:", error);
        showToast(handleError(error));
        posthog.capture("connection_error", {
          error: error instanceof Error ? error.message : "Unknown error",
          sourceType: sourceNode.data.type,
          targetType: targetNode.data.type,
        });
      }
    },
    [nodes, loadData, user?.id, showToast, posthog, dbUser]
  );

  // Save viewport state when it changes
  const onViewportChange = useCallback((viewport: Viewport) => {
    setViewport(viewport);
  }, []);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setNodes((nds) => applyNodeChanges(changes, nds) as Node<NodeData>[]);
  }, []);

  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    setEdges((eds) => applyEdgeChanges(changes, eds));
  }, []);

  const onNodeDragStop = useCallback(
    (_: React.MouseEvent, node: Node<NodeData>) => {
      // Track node drag
      posthog.capture("node_drag", {
        nodeType: node.data.type,
        nodeLabel: node.data.label,
        newPosition: node.position,
      });
    },
    [posthog]
  );

  // Helper function to find connected nodes and edges
  const findConnectedElements = useCallback(
    (nodeId: string) => {
      const connectedEdges = edges.filter(
        (edge) => edge.source === nodeId || edge.target === nodeId
      );

      const connectedNodeIds = new Set(
        connectedEdges.flatMap((edge) => [edge.source, edge.target])
      );
      // Remove the selected node from connected nodes
      connectedNodeIds.delete(nodeId);

      return {
        nodeIds: Array.from(connectedNodeIds),
        edgeIds: connectedEdges.map((edge) => edge.id),
      };
    },
    [edges]
  );

  // Update nodes and edges with selection state
  const updateNodesWithSelection = useCallback(
    (nodeId: string | null) => {
      if (!nodeId) {
        // Clear all selections
        setNodes((nodes) =>
          nodes.map((node) => ({
            ...node,
            data: { ...node.data, isSelected: false, isRelated: false },
          }))
        );
        setEdges((edges) =>
          edges.map((edge) => ({
            ...edge,
            data: { ...edge.data, isHighlighted: false },
          }))
        );
        return;
      }

      const { nodeIds: connectedNodeIds, edgeIds: connectedEdgeIds } =
        findConnectedElements(nodeId);

      setNodes((nodes) =>
        nodes.map((node) => ({
          ...node,
          data: {
            ...node.data,
            isSelected: node.id === nodeId,
            isRelated: connectedNodeIds.includes(node.id),
          },
        }))
      );

      setEdges((edges) =>
        edges.map((edge) => ({
          ...edge,
          data: {
            ...edge.data,
            isHighlighted: connectedEdgeIds.includes(edge.id),
          },
        }))
      );
    },
    [findConnectedElements]
  );

  // Handle node selection
  const onNodeClick = useCallback(
    (event: React.MouseEvent, node: Node) => {
      const newSelectedId = node.id === selectedNodeId ? null : node.id;
      setSelectedNodeId(newSelectedId);
      updateNodesWithSelection(newSelectedId);

      // Track node click
      posthog.capture("node_click", {
        nodeType: node.data.type,
        nodeLabel: node.data.label,
        isDeselect: newSelectedId === null,
      });
    },
    [selectedNodeId, updateNodesWithSelection, posthog]
  );

  // Clear selection when clicking on the canvas
  const onPaneClick = useCallback(() => {
    setSelectedNodeId(null);
    updateNodesWithSelection(null);
  }, [updateNodesWithSelection]);

  // Track filter changes
  useEffect(() => {
    if (statusFilter) {
      posthog.capture("filter_change", {
        newFilter: statusFilter,
      });
    }
  }, [statusFilter, posthog]);

  const handleAddTrilovation = () => {
    // Placeholder - will implement later
    console.log("Add Trilovation clicked");
  };

  return (
    <ProtectedRoute>
      <div className="h-screen w-screen bg-gray-900 text-white flex flex-col">
        {dbUser && <Header user={dbUser} />}
        <ReactFlowProvider>
          <div className="flex-1 p-4 pt-16">
            <FilterPanel onStatusChange={setStatusFilter} />
            {!isDataLoading && (
              <div style={{ width: "100vw", height: "calc(100vh - 220px)" }}>
                <ReactFlow
                  data-testid="react-flow"
                  nodes={nodes}
                  edges={edges}
                  onNodesChange={onNodesChange}
                  onEdgesChange={onEdgesChange}
                  onConnect={onConnect}
                  nodeTypes={nodeTypes}
                  edgeTypes={edgeTypes}
                  onNodeDragStop={onNodeDragStop}
                  onNodeClick={onNodeClick}
                  onPaneClick={onPaneClick}
                  fitView
                  defaultViewport={viewport}
                  onViewportChange={onViewportChange}
                  minZoom={0.1}
                  maxZoom={1.5}
                  fitViewOptions={{
                    padding: 0.2,
                    duration: 200,
                  }}
                >
                  <Background />
                  <Controls />
                </ReactFlow>
                <AddTrilovationModal
                  trigger={
                    <FloatingActionButton onClick={handleAddTrilovation} />
                  }
                  onSuccess={loadData}
                />
              </div>
            )}
          </div>
        </ReactFlowProvider>
      </div>
    </ProtectedRoute>
  );
}
