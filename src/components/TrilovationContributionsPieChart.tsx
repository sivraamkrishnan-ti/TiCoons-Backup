import { useEffect, useState } from "react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Legend,
  Tooltip,
} from "recharts";
import { supabase } from "@/lib/supabase";
import type { Database } from "@/lib/database.types";

interface ContributionData {
  name: string;
  value: number;
  percent: number;
}

interface TrilovationContributionsPieChartProps {
  trilovationId: string;
}

type Transfer = Database["public"]["Tables"]["transfers"]["Row"] & {
  user: Pick<
    Database["public"]["Tables"]["users"]["Row"],
    "role" | "full_name"
  > | null;
};

interface LabelProps {
  x: number;
  y: number;
  name: string;
  percent: number;
  textAnchor: string;
}

// Visually distinct colors for pie segments
const SEGMENT_COLORS = [
  "#4F46E5", // Indigo
  "#10B981", // Emerald
  "#8B5CF6", // Purple
  "#F59E0B", // Amber
  "#EF4444", // Red
  "#3B82F6", // Blue
  "#EC4899", // Pink
  "#14B8A6", // Teal
  "#F97316", // Orange
  "#6366F1", // Indigo
  "#84CC16", // Lime
  "#9333EA", // Purple
];

const renderCustomizedLabel = ({
  x,
  y,
  name,
  percent,
  textAnchor,
}: LabelProps) => {
  return (
    <text
      x={x}
      y={y}
      fill="white"
      textAnchor={textAnchor}
      dominantBaseline="central"
      className="text-[11px] font-medium"
    >
      {percent > 0.1 ? `${name} ${(percent * 100).toFixed(0)}%` : ""}
    </text>
  );
};

export function TrilovationContributionsPieChart({
  trilovationId,
}: TrilovationContributionsPieChartProps) {
  const [data, setData] = useState<ContributionData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchContributions = async () => {
      try {
        // Get all transfers for this trilovation
        const { data: transfers, error } = await supabase
          .from("transfers")
          .select<string, Transfer>(
            `
            amount,
            user:users!transfers_user_id_fkey (
              role,
              full_name
            )
          `
          )
          .eq("trilovation_id", trilovationId);

        if (error) throw error;

        // Filter out watchers from transfers
        const validTransfers = (transfers || []).filter(
          (t) =>
            t.user &&
            ["ticoon", "investor", "both", "admin"].includes(t.user.role)
        );

        const totalContributions = validTransfers.reduce(
          (acc, transfer) => acc + transfer.amount,
          0
        );

        // Calculate total contributions by user
        const contributionsByUser = validTransfers.reduce(
          (acc, transfer) => {
            if (!transfer.user) return acc;

            const key = transfer.user.full_name;
            if (!acc[key]) {
              acc[key] = {
                name: transfer.user.full_name,
                value: 0,
                percent: 0,
              };
            }
            acc[key].value += transfer.amount;
            acc[key].percent = acc[key].value / totalContributions;
            return acc;
          },
          {} as Record<string, ContributionData>
        );

        // Convert to array and sort by amount
        const chartData = Object.values(contributionsByUser).sort(
          (a, b) => b.value - a.value
        );

        setData(chartData);
      } catch (error) {
        console.error("Error fetching contributions:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchContributions();
  }, [trilovationId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[200px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900" />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-[200px] text-gray-500">
        No contributions recorded yet
      </div>
    );
  }

  return (
    <div className="h-[200px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            labelLine={false}
            label={renderCustomizedLabel}
            outerRadius={80}
            innerRadius={40}
            fill="#8884d8"
            dataKey="value"
            paddingAngle={2}
          >
            {data.map((entry, index) => (
              <Cell
                key={`cell-${index}`}
                fill={SEGMENT_COLORS[index % SEGMENT_COLORS.length]}
              />
            ))}
          </Pie>
          <Tooltip
            formatter={(
              value: number,
              _name: string,
              item: { payload?: ContributionData }
            ) => {
              if (!item.payload) return [value.toString(), _name];
              const percent = (item.payload.percent * 100).toFixed(2);
              return [
                `$${value.toLocaleString()} (${percent}%)`,
                item.payload.name,
              ];
            }}
          />
          <Legend
            formatter={(value: string) => {
              const item = data.find((d) => d.name === value);
              if (!item) return value;
              return `${item.name} (${(item.percent * 100).toFixed(2)}%)`;
            }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
