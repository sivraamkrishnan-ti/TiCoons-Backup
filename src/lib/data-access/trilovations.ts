import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { getYesterdayRangeUTC } from "@/lib/utils";

// Lazy initialization of Supabase client
let supabaseClient: ReturnType<typeof createClient<Database>> | null = null;

function getSupabaseClient() {
  if (!supabaseClient) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error("Missing Supabase environment variables");
    }

    supabaseClient = createClient<Database>(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return supabaseClient;
}

// Type for revenue entry with nested data from the query
type RevenueEntryWithNestedData = {
  id: string;
  amount: number;
  entry_date: string;
  created_at: string;
  trilovation_id: string;
  trilovations: {
    id: string;
    name: string;
    status: Database["public"]["Enums"]["trilovation_status"];
    total_revenue: number;
  };
  revenue_distributions: Array<{
    id: string;
    amount: number;
    share_percentage: number;
    user_id: string;
    users: {
      id: string;
      full_name: string;
    };
  }> | null;
};

// Clean types for our data access layer
type ActiveTrilovation = {
  id: string;
  name: string;
  /** A short marketing description of the Trilovation. Optional because some tests mock the object without it. */
  description?: string | null;
  current_funds: number;
  daily_cost: number;
  status: Database["public"]["Enums"]["trilovation_status"];
};

type ClosedTrilovation = {
  id: string;
  name: string;
  status: Database["public"]["Enums"]["trilovation_status"];
  total_revenue: number;
  current_funds: number;
  created_at: string | null;
};

type NewTrilovation = {
  id: string;
  name: string;
  status: Database["public"]["Enums"]["trilovation_status"];
  current_funds: number;
  daily_cost: number;
  created_at: string | null;
};

type RevenueGeneratingTrilovation = {
  id: string;
  name: string;
  status: Database["public"]["Enums"]["trilovation_status"];
  total_revenue: number;
  revenue_entries: {
    amount: number;
    entry_date: string;
    created_at: string;
    distributions: {
      user_id: string;
      user_name: string;
      amount: number;
      share_percentage: number;
    }[];
  }[];
};

type ReactivatedTrilovation = {
  id: string;
  name: string;
  status: Database["public"]["Enums"]["trilovation_status"];
  previous_status: Database["public"]["Enums"]["trilovation_status"];
  current_funds: number;
  daily_cost: number;
  created_at: string | null;
  reactivated_at: string;
};

type CompletedMilestone = {
  id: string;
  title: string;
  beneficiary: string;
  benefit: string;
  due_date: string;
  completed_at: string;
  trilovation_id: string;
  trilovation_name: string;
  trilovation_status: Database["public"]["Enums"]["trilovation_status"];
};

type MemberJoined = {
  id: string;
  ticoon_id: string;
  ticoon_name: string;
  trilovation_id: string;
  trilovation_name: string;
  joined_at: string;
};

type MemberLeft = {
  id: string;
  ticoon_id: string;
  ticoon_name: string;
  trilovation_id: string;
  trilovation_name: string;
  left_at: string;
};

type CEOAppointment = {
  trilovation_id: string;
  trilovation_name: string;
  user_id: string;
  user_name: string;
  appointed_at: string;
};

type CEORemoval = {
  trilovation_id: string;
  trilovation_name: string;
  user_id: string;
  user_name: string;
  event_type: string;
  event_reason: string;
  removed_at: string;
};

// CEO removal event types are reused across the codebase – define them once to avoid typos.
export const CEO_REMOVAL_EVENT_TYPES = [
  "REMOVED_BANKRUPTCY",
  "REMOVED_SUCCESSION",
  "REMOVED_MANUAL",
] as const;

// Data access functions that return clean data and handle errors internally
export async function getActiveTrilovations(): Promise<ActiveTrilovation[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("trilovations")
    .select("id, name, description, current_funds, daily_cost, status")
    .eq("status", "ACTIVE");

  if (error) {
    throw new Error(`Failed to fetch active trilovations: ${error.message}`);
  }

  return data || [];
}

export async function calculateTrilovationRunway(
  trilovationId: string
): Promise<number> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc("calculate_runway_weekdays", {
    trilovation_id: trilovationId,
  });

  if (error) {
    throw new Error(
      `Failed to calculate runway for trilovation ${trilovationId}: ${error.message}`
    );
  }

  if (data === null) {
    throw new Error(`No runway data returned for trilovation ${trilovationId}`);
  }

  return data;
}

export async function getYesterdayEstablishedTrilovations(): Promise<
  NewTrilovation[]
> {
  // Calculate yesterday's date range in UTC (eliminates server timezone dependencies)
  const { start: startOfYesterday, end: endOfYesterday } =
    getYesterdayRangeUTC();

  // Get trilovations created yesterday
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("trilovations")
    .select("id, name, status, current_funds, daily_cost, created_at")
    .gte("created_at", startOfYesterday.toISOString())
    .lte("created_at", endOfYesterday.toISOString())
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(
      `Failed to fetch yesterday's established trilovations: ${error.message}`
    );
  }

  return data || [];
}

export async function getYesterdayClosedTrilovations(): Promise<
  ClosedTrilovation[]
> {
  // Calculate yesterday's date range in UTC (eliminates server timezone dependencies)
  const { start: startOfYesterday, end: endOfYesterday } =
    getYesterdayRangeUTC();

  try {
    const supabase = getSupabaseClient();
    // First, try to use audit logs to find trilovations that changed status to ABANDONED or SOLD yesterday
    const { data: auditData, error: auditError } = await supabase
      .from("audit_logs")
      .select("record_id, old_data, new_data, changed_at")
      .eq("table_name", "trilovations")
      .eq("operation", "UPDATE")
      .gte("changed_at", startOfYesterday.toISOString())
      .lte("changed_at", endOfYesterday.toISOString());

    if (!auditError && auditData && auditData.length > 0) {
      // Filter for status changes to ABANDONED or SOLD
      const statusChangeIds = auditData
        .filter(
          (log: {
            old_data: unknown;
            new_data: unknown;
            record_id: string;
          }) => {
            const oldData = log.old_data as Record<string, unknown>;
            const newData = log.new_data as Record<string, unknown>;
            const oldStatus = oldData?.status as string;
            const newStatus = newData?.status as string;

            // Check if status changed TO ABANDONED or SOLD (and wasn't already closed)
            return (
              (newStatus === "ABANDONED" || newStatus === "SOLD") &&
              oldStatus !== "ABANDONED" &&
              oldStatus !== "SOLD"
            );
          }
        )
        .map((log: { record_id: string }) => log.record_id);

      if (statusChangeIds.length > 0) {
        // Get the current trilovation details for the ones that were closed
        const { data: trilovations, error: trilovationError } = await supabase
          .from("trilovations")
          .select("id, name, status, total_revenue, current_funds, created_at")
          .in("id", statusChangeIds)
          .in("status", ["ABANDONED", "SOLD"]);

        if (!trilovationError && trilovations) {
          return trilovations;
        }
      }
    }

    // Fallback: If audit logs don't work or no data, return empty array
    // (We could also fall back to checking created_at, but that would be misleading
    // as it would only show companies created AND closed on the same day)
    return [];
  } catch (error) {
    throw new Error(
      `Failed to fetch yesterday's closed trilovations: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

export async function getYesterdayRevenueGeneratingTrilovations(): Promise<
  RevenueGeneratingTrilovation[]
> {
  // Calculate yesterday's date range in UTC (eliminates server timezone dependencies)
  const { start: startOfYesterday, end: endOfYesterday } =
    getYesterdayRangeUTC();

  try {
    const supabase = getSupabaseClient();

    // Get revenue entries from yesterday with their trilovation details and distributions
    const { data: revenueEntries, error: revenueError } = await supabase
      .from("revenue_entries")
      .select(
        `
        id,
        amount,
        entry_date,
        created_at,
        trilovation_id,
        trilovations!inner (
          id,
          name,
          status,
          total_revenue
        ),
        revenue_distributions (
          id,
          amount,
          share_percentage,
          user_id,
          users!inner (
            id,
            full_name
          )
        )
      `
      )
      .gte("entry_date", startOfYesterday.toISOString().split("T")[0])
      .lte("entry_date", endOfYesterday.toISOString().split("T")[0])
      .order("entry_date", { ascending: false });

    if (revenueError) {
      throw new Error(
        `Failed to fetch yesterday's revenue entries: ${revenueError.message}`
      );
    }

    if (!revenueEntries || revenueEntries.length === 0) {
      return [];
    }

    // Group revenue entries by trilovation
    const trilovationMap = new Map<string, RevenueGeneratingTrilovation>();

    revenueEntries.forEach((entry: RevenueEntryWithNestedData) => {
      const trilovationId = entry.trilovation_id;
      const trilovation = entry.trilovations;

      if (!trilovationMap.has(trilovationId)) {
        trilovationMap.set(trilovationId, {
          id: trilovation.id,
          name: trilovation.name,
          status: trilovation.status,
          total_revenue: trilovation.total_revenue,
          revenue_entries: [],
        });
      }

      // Format distributions for this revenue entry
      const distributions =
        entry.revenue_distributions?.map((dist) => ({
          user_id: dist.user_id,
          user_name: dist.users.full_name,
          amount: dist.amount,
          share_percentage: dist.share_percentage,
        })) || [];

      trilovationMap.get(trilovationId)!.revenue_entries.push({
        amount: entry.amount,
        entry_date: entry.entry_date,
        created_at: entry.created_at,
        distributions: distributions,
      });
    });

    return Array.from(trilovationMap.values());
  } catch (error) {
    throw new Error(
      `Failed to fetch yesterday's revenue generating trilovations: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

export async function getYesterdayReactivatedTrilovations(): Promise<
  ReactivatedTrilovation[]
> {
  // Calculate yesterday's date range in UTC (eliminates server timezone dependencies)
  const { start: startOfYesterday, end: endOfYesterday } =
    getYesterdayRangeUTC();

  try {
    const supabase = getSupabaseClient();

    // First, get trilovations that changed status to ACTIVE yesterday using audit logs
    const { data: auditData, error: auditError } = await supabase
      .from("audit_logs")
      .select("record_id, old_data, new_data, changed_at")
      .eq("table_name", "trilovations")
      .eq("operation", "UPDATE")
      .gte("changed_at", startOfYesterday.toISOString())
      .lte("changed_at", endOfYesterday.toISOString());

    if (auditError) {
      throw new Error(`Failed to fetch audit logs: ${auditError.message}`);
    }

    if (!auditData || auditData.length === 0) {
      return [];
    }

    // Filter for status changes TO ACTIVE from other statuses
    const reactivatedTrilovations: Array<{
      trilovationId: string;
      previousStatus: string;
      reactivatedAt: string;
    }> = [];

    auditData.forEach((log) => {
      const oldData = log.old_data as Record<string, unknown>;
      const newData = log.new_data as Record<string, unknown>;
      const oldStatus = oldData?.status as string;
      const newStatus = newData?.status as string;

      // Check if status changed TO ACTIVE from any other status
      if (newStatus === "ACTIVE" && oldStatus !== "ACTIVE" && oldStatus) {
        reactivatedTrilovations.push({
          trilovationId: log.record_id,
          previousStatus: oldStatus,
          reactivatedAt: log.changed_at,
        });
      }
    });

    if (reactivatedTrilovations.length === 0) {
      return [];
    }

    // Get the current trilovation details for the ones that were reactivated
    const { data: trilovations, error: trilovationError } = await supabase
      .from("trilovations")
      .select("id, name, status, current_funds, daily_cost, created_at")
      .in(
        "id",
        reactivatedTrilovations.map((t) => t.trilovationId)
      )
      .eq("status", "ACTIVE");

    if (trilovationError) {
      throw new Error(
        `Failed to fetch trilovation details: ${trilovationError.message}`
      );
    }

    if (!trilovations || trilovations.length === 0) {
      return [];
    }

    // Filter out trilovations that were created yesterday (they're covered by new establishments)
    const filteredTrilovations = trilovations.filter((trilovation) => {
      if (!trilovation.created_at) return true;

      const createdAt = new Date(trilovation.created_at);
      return createdAt < startOfYesterday || createdAt > endOfYesterday;
    });

    // Combine with audit log data to include previous status and reactivation time
    const result: ReactivatedTrilovation[] = filteredTrilovations.map(
      (trilovation) => {
        const auditInfo = reactivatedTrilovations.find(
          (r) => r.trilovationId === trilovation.id
        );
        return {
          id: trilovation.id,
          name: trilovation.name,
          status: trilovation.status,
          previous_status:
            auditInfo?.previousStatus as Database["public"]["Enums"]["trilovation_status"],
          current_funds: trilovation.current_funds,
          daily_cost: trilovation.daily_cost,
          created_at: trilovation.created_at,
          reactivated_at: auditInfo?.reactivatedAt || "",
        };
      }
    );

    return result;
  } catch (error) {
    throw new Error(
      `Failed to fetch yesterday's reactivated trilovations: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

export async function getYesterdayCompletedMilestones(): Promise<
  CompletedMilestone[]
> {
  // Calculate yesterday's date range in UTC (eliminates server timezone dependencies)
  const { start: startOfYesterday, end: endOfYesterday } =
    getYesterdayRangeUTC();

  try {
    const supabase = getSupabaseClient();

    // Get milestones that were completed yesterday (updated_at within yesterday's range)
    // and are currently marked as completed, only from ACTIVE trilovations
    const { data: milestones, error: milestoneError } = await supabase
      .from("milestones")
      .select(
        `
        id,
        title,
        beneficiary,
        benefit,
        due_date,
        updated_at,
        trilovation_id,
        trilovations!inner (
          id,
          name,
          status
        )
      `
      )
      .eq("completed", true)
      .eq("trilovations.status", "ACTIVE")
      .gte("updated_at", startOfYesterday.toISOString())
      .lte("updated_at", endOfYesterday.toISOString())
      .order("updated_at", { ascending: false });

    if (milestoneError) {
      throw new Error(
        `Failed to fetch yesterday's completed milestones: ${milestoneError.message}`
      );
    }

    if (!milestones || milestones.length === 0) {
      return [];
    }

    // Transform the data to match our clean type
    const result: CompletedMilestone[] = milestones.map((milestone) => ({
      id: milestone.id,
      title: milestone.title,
      beneficiary: milestone.beneficiary,
      benefit: milestone.benefit,
      due_date: milestone.due_date,
      completed_at: milestone.updated_at,
      trilovation_id: milestone.trilovation_id,
      trilovation_name: milestone.trilovations.name,
      trilovation_status: milestone.trilovations.status,
    }));

    return result;
  } catch (error) {
    throw new Error(
      `Failed to fetch yesterday's completed milestones: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

export async function getYesterdayNewMembers(): Promise<MemberJoined[]> {
  // Calculate yesterday's date range in UTC (eliminates server timezone dependencies)
  const { start: startOfYesterday, end: endOfYesterday } =
    getYesterdayRangeUTC();

  try {
    const supabase = getSupabaseClient();

    // Get INSERT operations on ticoon_trilovations from yesterday using audit logs
    const { data: auditData, error: auditError } = await supabase
      .from("audit_logs")
      .select("record_id, new_data, changed_at")
      .eq("table_name", "ticoon_trilovations")
      .eq("operation", "INSERT")
      .gte("changed_at", startOfYesterday.toISOString())
      .lte("changed_at", endOfYesterday.toISOString());

    if (auditError) {
      throw new Error(`Failed to fetch audit logs: ${auditError.message}`);
    }

    if (!auditData || auditData.length === 0) {
      return [];
    }

    // Extract member IDs and trilovation IDs from audit data
    const memberData: Array<{
      id: string;
      ticoonId: string;
      trilovationId: string;
      joinedAt: string;
    }> = [];

    auditData.forEach((log) => {
      const newData = log.new_data as Record<string, unknown>;
      if (newData?.ticoon_id && newData?.trilovation_id) {
        memberData.push({
          id: log.record_id,
          ticoonId: newData.ticoon_id as string,
          trilovationId: newData.trilovation_id as string,
          joinedAt: log.changed_at,
        });
      }
    });

    if (memberData.length === 0) {
      return [];
    }

    // Get user and trilovation details
    const ticoonIds = [...new Set(memberData.map((m) => m.ticoonId))];
    const trilovationIds = [...new Set(memberData.map((m) => m.trilovationId))];

    const [{ data: users }, { data: trilovations }] = await Promise.all([
      supabase.from("users").select("id, full_name").in("id", ticoonIds),
      supabase.from("trilovations").select("id, name").in("id", trilovationIds),
    ]);

    if (!users || !trilovations) {
      return [];
    }

    // Combine the data
    const result: MemberJoined[] = memberData.map((member) => {
      const user = users.find((u) => u.id === member.ticoonId);
      const trilovation = trilovations.find(
        (t) => t.id === member.trilovationId
      );

      return {
        id: member.id,
        ticoon_id: member.ticoonId,
        ticoon_name: user?.full_name || "Unknown",
        trilovation_id: member.trilovationId,
        trilovation_name: trilovation?.name || "Unknown",
        joined_at: member.joinedAt,
      };
    });

    return result;
  } catch (error) {
    throw new Error(
      `Failed to fetch yesterday's new members: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

export async function getYesterdayMembersLeft(): Promise<MemberLeft[]> {
  // Calculate yesterday's date range in UTC (eliminates server timezone dependencies)
  const { start: startOfYesterday, end: endOfYesterday } =
    getYesterdayRangeUTC();

  try {
    const supabase = getSupabaseClient();

    // Get DELETE operations on ticoon_trilovations from yesterday using audit logs
    const { data: auditData, error: auditError } = await supabase
      .from("audit_logs")
      .select("record_id, old_data, changed_at")
      .eq("table_name", "ticoon_trilovations")
      .eq("operation", "DELETE")
      .gte("changed_at", startOfYesterday.toISOString())
      .lte("changed_at", endOfYesterday.toISOString());

    if (auditError) {
      throw new Error(`Failed to fetch audit logs: ${auditError.message}`);
    }

    if (!auditData || auditData.length === 0) {
      return [];
    }

    // Extract member IDs and trilovation IDs from audit data
    const memberData: Array<{
      id: string;
      ticoonId: string;
      trilovationId: string;
      leftAt: string;
    }> = [];

    auditData.forEach((log) => {
      const oldData = log.old_data as Record<string, unknown>;
      if (oldData?.ticoon_id && oldData?.trilovation_id) {
        memberData.push({
          id: log.record_id,
          ticoonId: oldData.ticoon_id as string,
          trilovationId: oldData.trilovation_id as string,
          leftAt: log.changed_at,
        });
      }
    });

    if (memberData.length === 0) {
      return [];
    }

    // Get user and trilovation details
    const ticoonIds = [...new Set(memberData.map((m) => m.ticoonId))];
    const trilovationIds = [...new Set(memberData.map((m) => m.trilovationId))];

    const [{ data: users }, { data: trilovations }] = await Promise.all([
      supabase.from("users").select("id, full_name").in("id", ticoonIds),
      supabase.from("trilovations").select("id, name").in("id", trilovationIds),
    ]);

    if (!users || !trilovations) {
      return [];
    }

    // Combine the data
    const result: MemberLeft[] = memberData.map((member) => {
      const user = users.find((u) => u.id === member.ticoonId);
      const trilovation = trilovations.find(
        (t) => t.id === member.trilovationId
      );

      return {
        id: member.id,
        ticoon_id: member.ticoonId,
        ticoon_name: user?.full_name || "Unknown",
        trilovation_id: member.trilovationId,
        trilovation_name: trilovation?.name || "Unknown",
        left_at: member.leftAt,
      };
    });

    return result;
  } catch (error) {
    throw new Error(
      `Failed to fetch yesterday's members who left: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

export async function getYesterdayCEOAppointments(): Promise<CEOAppointment[]> {
  // Calculate yesterday's date range in UTC
  const { start: startOfYesterday, end: endOfYesterday } =
    getYesterdayRangeUTC();

  try {
    const supabase = getSupabaseClient();

    // Get 'APPOINTED' events from ceo_history from yesterday
    const { data, error } = await supabase
      .from("ceo_history")
      .select(
        `
        trilovation_id,
        user_id,
        created_at,
        trilovations (
          name
        ),
        users (
          full_name
        )
      `
      )
      .eq("event_type", "APPOINTED")
      .gte("created_at", startOfYesterday.toISOString())
      .lte("created_at", endOfYesterday.toISOString());

    if (error) {
      throw new Error(
        `Failed to fetch yesterday's CEO appointments: ${error.message}`
      );
    }

    if (!data) {
      return [];
    }

    // Transform the data to our clean type
    const result: CEOAppointment[] = data
      .map((appointment) => {
        if (
          !appointment.trilovations ||
          !appointment.users ||
          !appointment.user_id
        ) {
          return null;
        }
        return {
          trilovation_id: appointment.trilovation_id,
          trilovation_name: appointment.trilovations.name,
          user_id: appointment.user_id,
          user_name: appointment.users.full_name,
          appointed_at: appointment.created_at,
        };
      })
      .filter(
        (result): result is NonNullable<typeof result> => result !== null
      );

    return result;
  } catch (error) {
    throw new Error(
      `Failed to process yesterday's CEO appointments: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}

export async function getYesterdayCEORemovals(): Promise<CEORemoval[]> {
  // Calculate yesterday's date range in UTC
  const { start: startOfYesterday, end: endOfYesterday } =
    getYesterdayRangeUTC();

  try {
    const supabase = getSupabaseClient();

    // Get removal events from ceo_history from yesterday
    const { data, error } = await supabase
      .from("ceo_history")
      .select(
        `
        trilovation_id,
        user_id,
        event_type,
        event_reason,
        created_at,
        trilovations (
          name
        ),
        users (
          full_name
        )
      `
      )
      .in("event_type", CEO_REMOVAL_EVENT_TYPES)
      .gte("created_at", startOfYesterday.toISOString())
      .lte("created_at", endOfYesterday.toISOString());

    if (error) {
      throw new Error(
        `Failed to fetch yesterday's CEO removals: ${error.message}`
      );
    }

    if (!data) {
      return [];
    }

    // Transform the data to our clean type
    const result: CEORemoval[] = data
      .map((removal) => {
        if (!removal.trilovations || !removal.users || !removal.user_id) {
          return null;
        }
        return {
          trilovation_id: removal.trilovation_id,
          trilovation_name: removal.trilovations.name,
          user_id: removal.user_id,
          user_name: removal.users.full_name,
          event_type: removal.event_type,
          event_reason: removal.event_reason || "No reason provided",
          removed_at: removal.created_at,
        };
      })
      .filter(
        (result): result is NonNullable<typeof result> => result !== null
      );

    return result;
  } catch (error) {
    throw new Error(
      `Failed to process yesterday's CEO removals: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}
