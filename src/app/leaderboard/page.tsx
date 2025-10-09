"use client";

import { useEffect, useState } from "react";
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
    status: TrilovationStatus;
    createdAt: string;
}

export default function LeaderboardPage() {
    const { dbUser } = useProfile();
    const { showToast } = useToast();
    const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        loadLeaderboardData();
    }, []);

    const loadLeaderboardData = async () => {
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

            // Get all transfers grouped by trilovation
            const { data: transfers, error: transfersError } = await supabase
                .from("transfers")
                .select("trilovation_id, amount");

            if (transfersError) throw transfersError;

            // Calculate total cost per trilovation
            const costByTrilovation = (transfers || []).reduce(
                (acc, transfer) => {
                    acc[transfer.trilovation_id] =
                        (acc[transfer.trilovation_id] || 0) + Number(transfer.amount);
                    return acc;
                },
                {} as Record<string, number>
            );

            // Get bankruptcy removal counts
            const { data: ceoHistory, error: ceoHistoryError } = await supabase
                .from("ceo_history")
                .select("trilovation_id")
                .eq("event_type", "REMOVED_BANKRUPTCY");

            if (ceoHistoryError) throw ceoHistoryError;

            // Count bankruptcies per trilovation
            const bankruptciesByTrilovation = (ceoHistory || []).reduce(
                (acc, event) => {
                    acc[event.trilovation_id] = (acc[event.trilovation_id] || 0) + 1;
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

                return {
                    id: t.id,
                    name: t.name,
                    totalCost,
                    totalRevenue,
                    revenuePerCost,
                    bankruptcyCount,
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
    };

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

    return (
        <ProtectedRoute>
            <div className="min-h-screen bg-gray-900 text-white flex flex-col">
                {dbUser && <Header user={dbUser} />}
                <div className="flex-1 p-8 pt-20">
                    <div className="max-w-7xl mx-auto">
                        <h1 className="text-4xl font-bold mb-8 text-center">
                            Trilovation Leaderboard
                        </h1>

                        {isLoading ? (
                            <div className="flex items-center justify-center h-64">
                                <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-white" />
                            </div>
                        ) : leaderboard.length === 0 ? (
                            <div className="text-center text-gray-400 py-16">
                                No trilovations found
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
                                                CEO Bankruptcies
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
                                        {leaderboard.map((entry, index) => (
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
