"use client";

import { useEffect, useState, useCallback } from "react";
import { Header } from "@/components/Header";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useProfile } from "@/lib/hooks/useProfile";
import { supabase } from "@/lib/supabase";
import { handleError } from "@/lib/handle-error";
import { useToast } from "@/lib/toast-context";
import type { Database } from "@/lib/database.types";

type TrilovationStatus = Database["public"]["Enums"]["trilovation_status"];

interface LeaderboardEntry {
  id: string;
  name: string;
  totalCost: number;
  totalRevenue: number;
  revenuePerCost: number;
  bankruptcyCount: number;
  bankruptcyCountQ4_2025: number;
  status: TrilovationStatus;
  createdAt: string;
}

export default function LeaderboardPage() {
  const { dbUser } = useProfile();
  const { showToast } = useToast();
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showOnlyActive, setShowOnlyActive] = useState(true);

  const loadLeaderboardData = useCallback(async () => {
    try {
      setIsLoading(true);

      // Get all trilovations with their total revenue, status, and creation date
      const { data: trilovations, error: trilovationsError } = await supabase
        .from("trilovations")
        .select("id, name, total_revenue, status, created_at");

      if (trilovationsError) throw trilovationsError;

      if (!trilovations) {
        setLeaderboard([]);
        return;
      }

      // Fetch all cost records and aggregate client-side
      // Supabase has a default limit of 1000 rows, so we fetch in batches to get everything
      let allCostRecords: Array<{ trilovation_id: string; amount: number }> =
        [];
      let from = 0;
      const batchSize = 1000;
      let hasMore = true;

      while (hasMore) {
        const { data: costRecords, error: costRecordsError } = await supabase
          .from("cost_records")
          .select("trilovation_id, amount")
          .range(from, from + batchSize - 1);

        if (costRecordsError) throw costRecordsError;

        if (costRecords && costRecords.length > 0) {
          allCostRecords = allCostRecords.concat(costRecords);
          from += batchSize;
          hasMore = costRecords.length === batchSize;
        } else {
          hasMore = false;
        }
      }

      // Calculate total cost per trilovation from all cost_records
      const costByTrilovation = allCostRecords.reduce(
        (acc, costRecord) => {
          const amount = parseFloat(String(costRecord.amount || 0));
          acc[costRecord.trilovation_id] =
            (acc[costRecord.trilovation_id] || 0) + amount;
          return acc;
        },
        {} as Record<string, number>
      );

      // Get bankruptcy removal counts (all time)
      const { data: ceoHistory, error: ceoHistoryError } = await supabase
        .from("ceo_history")
        .select("trilovation_id, created_at")
        .eq("event_type", "REMOVED_BANKRUPTCY");

      if (ceoHistoryError) throw ceoHistoryError;

      // Define Q4-2025 date range (October 1 - December 31, 2025)
      const q4_2025_start = new Date("2025-10-01T00:00:00Z");
      const q4_2025_end = new Date("2025-12-31T23:59:59Z");

      // Count bankruptcies per trilovation (all time)
      const bankruptciesByTrilovation = (ceoHistory || []).reduce(
        (acc, event) => {
          acc[event.trilovation_id] = (acc[event.trilovation_id] || 0) + 1;
          return acc;
        },
        {} as Record<string, number>
      );

      // Count bankruptcies in Q4-2025 per trilovation
      const bankruptciesQ4_2025ByTrilovation = (ceoHistory || []).reduce(
        (acc, event) => {
          const eventDate = new Date(event.created_at);
          if (eventDate >= q4_2025_start && eventDate <= q4_2025_end) {
            acc[event.trilovation_id] = (acc[event.trilovation_id] || 0) + 1;
          }
          return acc;
        },
        {} as Record<string, number>
      );

      // Combine data
      const leaderboardData: LeaderboardEntry[] = trilovations.map((t) => {
        const totalCost = costByTrilovation[t.id] || 0;
        const totalRevenue = Number(t.total_revenue);
        const revenuePerCost = totalCost > 0 ? totalRevenue / totalCost : 0;
        const bankruptcyCount = bankruptciesByTrilovation[t.id] || 0;
        const bankruptcyCountQ4_2025 =
          bankruptciesQ4_2025ByTrilovation[t.id] || 0;

        return {
          id: t.id,
          name: t.name,
          totalCost,
          totalRevenue,
          revenuePerCost,
          bankruptcyCount,
          bankruptcyCountQ4_2025,
          status: t.status,
          createdAt: t.created_at || "",
        };
      });

      // Sort by revenue/cost ratio (descending)
      leaderboardData.sort((a, b) => b.revenuePerCost - a.revenuePerCost);

      setLeaderboard(leaderboardData);
    } catch (error) {
      console.error("Error loading leaderboard data:", error);
      showToast(handleError(error));
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadLeaderboardData();
  }, [loadLeaderboardData]);

  const formatCurrency = (value: number) => {
    return `$${value.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatRatio = (value: number) => {
    return value.toFixed(2);
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    return date.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const getStatusDisplay = (status: TrilovationStatus) => {
    const statusConfig: Record<
      TrilovationStatus,
      { label: string; className: string }
    > = {
      ACTIVE: {
        label: "Active",
        className: "bg-green-900 text-green-200",
      },
      PAUSED: {
        label: "Paused",
        className: "bg-yellow-900 text-yellow-200",
      },
      ABANDONED: {
        label: "Abandoned",
        className: "bg-red-900 text-red-200",
      },
      SOLD: {
        label: "Sold",
        className: "bg-blue-900 text-blue-200",
      },
      INBACKLOG: {
        label: "In Backlog",
        className: "bg-gray-700 text-gray-300",
      },
    };

    const config = statusConfig[status];
    return (
      <span
        className={`px-3 py-1 rounded-full text-xs font-semibold ${config.className}`}
      >
        {config.label}
      </span>
    );
  };

  const filteredLeaderboard = showOnlyActive
    ? leaderboard.filter((entry) => entry.status === "ACTIVE")
    : leaderboard;

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-900 text-white flex flex-col">
        {dbUser && <Header user={dbUser} />}
        <div className="flex-1 p-6 pt-20">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-6">
              <h1 className="text-3xl font-bold">Trilovation Leaderboard</h1>
              <label className="flex items-center gap-2 cursor-pointer bg-gray-800 px-4 py-2 rounded-lg hover:bg-gray-750 transition-colors">
                <input
                  type="checkbox"
                  checked={showOnlyActive}
                  onChange={(e) => setShowOnlyActive(e.target.checked)}
                  className="w-4 h-4 text-blue-600 bg-gray-700 border-gray-600 rounded focus:ring-blue-500 focus:ring-2 cursor-pointer"
                />
                <span className="text-sm font-medium text-gray-200">
                  Show only active
                </span>
              </label>
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center h-64">
                <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-white" />
              </div>
            ) : filteredLeaderboard.length === 0 ? (
              <div className="text-center text-gray-400 py-16">
                {showOnlyActive
                  ? "No active trilovations found"
                  : "No trilovations found"}
              </div>
            ) : (
              <div className="bg-gray-800 rounded-lg shadow-xl overflow-hidden">
                <table className="w-full">
                  <thead className="bg-gray-700">
                    <tr>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-200">
                        Rank
                      </th>
                      <th className="px-6 py-4 text-left text-sm font-semibold text-gray-200">
                        Trilovation Name
                      </th>
                      <th className="px-6 py-4 text-center text-sm font-semibold text-gray-200">
                        Bankruptcies (Q4-2025)
                      </th>
                      <th className="px-6 py-4 text-right text-sm font-semibold text-gray-200">
                        Revenue/Cost
                      </th>
                      <th className="px-6 py-4 text-right text-sm font-semibold text-gray-200">
                        Total Cost
                      </th>
                      <th className="px-6 py-4 text-right text-sm font-semibold text-gray-200">
                        Total Revenue
                      </th>
                      <th className="px-6 py-4 text-center text-sm font-semibold text-gray-200">
                        Bankruptcies (Total)
                      </th>
                      <th className="px-6 py-4 text-center text-sm font-semibold text-gray-200">
                        Created
                      </th>
                      <th className="px-6 py-4 text-center text-sm font-semibold text-gray-200">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-700">
                    {filteredLeaderboard.map((entry, index) => (
                      <tr
                        key={entry.id}
                        className="hover:bg-gray-750 transition-colors"
                      >
                        <td className="px-6 py-4 text-sm">
                          <span className="font-bold text-lg">
                            #{index + 1}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm font-medium">
                          {entry.name}
                        </td>
                        <td className="px-6 py-4 text-sm text-center">
                          <span
                            className={
                              entry.bankruptcyCountQ4_2025 > 0
                                ? "bg-orange-900 text-orange-200 px-3 py-1 rounded-full font-semibold"
                                : "text-gray-400"
                            }
                          >
                            {entry.bankruptcyCountQ4_2025}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-right font-mono">
                          <span
                            className={
                              entry.revenuePerCost >= 1
                                ? "text-green-400 font-bold"
                                : entry.revenuePerCost > 0.5
                                  ? "text-yellow-400"
                                  : "text-red-400"
                            }
                          >
                            {formatRatio(entry.revenuePerCost)}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-right font-mono">
                          {formatCurrency(entry.totalCost)}
                        </td>
                        <td className="px-6 py-4 text-sm text-right font-mono">
                          {formatCurrency(entry.totalRevenue)}
                        </td>
                        <td className="px-6 py-4 text-sm text-center">
                          <span
                            className={
                              entry.bankruptcyCount > 0
                                ? "bg-red-900 text-red-200 px-3 py-1 rounded-full font-semibold"
                                : "text-gray-400"
                            }
                          >
                            {entry.bankruptcyCount}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-center text-gray-300">
                          {formatDate(entry.createdAt)}
                        </td>
                        <td className="px-6 py-4 text-sm text-center">
                          {getStatusDisplay(entry.status)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
