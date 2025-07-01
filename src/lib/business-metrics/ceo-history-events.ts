import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { getYesterdayRangeUTC } from "@/lib/utils";
import type { BusinessMetricResult } from "./types";

/**
 * Extracts *all* CEO history events (appointments, removals, successions …) that
 * happened yesterday and formats them for digest consumption.
 */
export async function getCEOHistoryEvents(): Promise<BusinessMetricResult> {
  try {
    const { start: startOfYesterday, end: endOfYesterday } =
      getYesterdayRangeUTC();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error("Missing Supabase environment variables");
    }

    const supabase = createClient<Database>(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Query all ceo_history events from yesterday, with nested trilovation and user data
    const { data, error } = await supabase
      .from("ceo_history")
      .select(
        `
        event_type,
        event_reason,
        created_at,
        trilovations ( name ),
        users ( full_name )
      `
      )
      .gte("created_at", startOfYesterday.toISOString())
      .lte("created_at", endOfYesterday.toISOString())
      .order("created_at", { ascending: true });

    if (error) {
      throw new Error(`Failed to fetch CEO history events: ${error.message}`);
    }

    if (!data || data.length === 0) {
      return {
        metric: "CEO History Events",
        summary: "🟢 No CEO changes were recorded yesterday",
      };
    }

    // Define a type to avoid `any` usage in the transformation below
    type HistoryRow = {
      event_type: string | null;
      event_reason: string | null;
      created_at: string;
      trilovations: { name: string } | null;
      users: { full_name: string } | null;
    };

    const eventList = (data as HistoryRow[]).map((row) => {
      const trilovationName = row.trilovations?.name ?? "Unknown Trilovation";
      const userName = row.users?.full_name ?? "Unknown CEO";
      const type = row.event_type ?? "UNKNOWN";
      const reason = row.event_reason ? ` (${row.event_reason})` : "";
      return `• ${trilovationName}: ${type} – ${userName}${reason}`;
    });

    return {
      metric: "CEO History Events",
      summary: `🏛️ ${eventList.length} CEO event${
        eventList.length > 1 ? "s" : ""
      } yesterday:\n${eventList.join("\n")}`,
    };
  } catch (error) {
    console.error("Error processing CEO history events metric:", error);
    return {
      metric: "CEO History Events",
      summary:
        "❌ Error: Unable to assess yesterday's CEO history events. Please check system logs.",
    };
  }
}
