import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const supabaseServiceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV5cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("Missing Supabase environment variables");
}

// Create a service role client - service role key automatically bypasses RLS
// Don't set explicit Authorization header as it can cause JWT validation issues
// The service role key in createClient is sufficient
const supabase = createClient<Database>(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
});

async function authenticateUser(request: NextRequest): Promise<string | null> {
  const authHeader = request.headers.get("authorization");

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.substring(7);

  try {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(token);

    if (error || !user) {
      return null;
    }

    return user.id;
  } catch (error) {
    console.error("Authentication error:", error);
    return null;
  }
}

interface UpdateSaleRequestBody {
  action: "approve" | "reject" | "cancel";
}

// PATCH /api/holding-sale-requests/[id] - Approve, reject, or cancel a sale request
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  try {
    const userId = await authenticateUser(request);
    if (!userId) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const { id: requestId } = await params;
    const body: UpdateSaleRequestBody = await request.json();
    const { action } = body;

    if (!action || !["approve", "reject", "cancel"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid action. Must be 'approve', 'reject', or 'cancel'" },
        { status: 400 }
      );
    }

    // Use user's JWT token to query - RLS policy allows users to view their own sale requests
    // This avoids JWT validation issues with service role key
    const authHeader = request.headers.get("authorization");
    const userToken = authHeader?.startsWith("Bearer ")
      ? authHeader.substring(7)
      : null;

    // Use the same default anon key as in supabase.ts
    const anonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";

    // Create a client with user's JWT token - RLS will allow access if user is seller or buyer
    const userClient = userToken
      ? createClient<Database>(supabaseUrl, anonKey, {
          global: {
            headers: {
              Authorization: `Bearer ${userToken}`,
            },
          },
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        })
      : supabase; // Fallback to service role if no token

    const { data: saleRequest, error: fetchError } = await userClient
      .from("holding_sale_requests")
      .select("*")
      .eq("id", requestId)
      .single();

    if (fetchError) {
      return NextResponse.json(
        { error: "Failed to fetch sale request" },
        { status: 500 }
      );
    }

    if (!saleRequest) {
      return NextResponse.json(
        { error: "Sale request not found" },
        { status: 404 }
      );
    }

    // Verify user has permission
    if (action === "approve" || action === "reject") {
      if (saleRequest.buyer_id !== userId) {
        return NextResponse.json(
          { error: "Only the buyer can approve or reject requests" },
          { status: 403 }
        );
      }
    } else if (action === "cancel") {
      if (saleRequest.seller_id !== userId) {
        return NextResponse.json(
          { error: "Only the seller can cancel requests" },
          { status: 403 }
        );
      }
    }

    // Verify request is in a valid state
    if (saleRequest.status !== "PENDING") {
      return NextResponse.json(
        {
          error: `Cannot ${action} request. Current status: ${saleRequest.status}`,
        },
        { status: 400 }
      );
    }

    if (action === "approve") {
      // Call the transfer function
      const { data: transferResult, error: transferError } = await supabase.rpc(
        "transfer_holdings",
        {
          p_request_id: requestId,
        }
      );

      if (transferError) {
        console.error("Error transferring holdings:", transferError);
        return NextResponse.json(
          {
            error:
              transferError.message ||
              "Failed to transfer holdings. Transaction may have been rolled back.",
          },
          { status: 500 }
        );
      }

      // Fetch the updated request using user's JWT token (RLS allows access)
      const authHeader = request.headers.get("authorization");
      const userToken = authHeader?.startsWith("Bearer ")
        ? authHeader.substring(7)
        : null;
      const anonKey =
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
      const userClient = userToken
        ? createClient<Database>(supabaseUrl, anonKey, {
            global: {
              headers: {
                Authorization: `Bearer ${userToken}`,
              },
            },
            auth: {
              persistSession: false,
              autoRefreshToken: false,
            },
          })
        : supabase;

      const { data: updatedRequest, error: updateError } = await userClient
        .from("holding_sale_requests")
        .select("*")
        .eq("id", requestId)
        .single();

      if (updateError || !updatedRequest) {
        console.error("Error fetching updated request:", updateError);
        return NextResponse.json(
          { error: "Transfer completed but failed to fetch updated request" },
          { status: 500 }
        );
      }

      // Fetch related data separately
      const sellerIds = [updatedRequest.seller_id];
      const buyerIds = [updatedRequest.buyer_id];
      const trilovationIds = [updatedRequest.trilovation_id];

      const [sellersResult, buyersResult, trilovationsResult] =
        await Promise.all([
          supabase
            .from("users")
            .select("id, full_name, email")
            .in("id", sellerIds),
          supabase
            .from("users")
            .select("id, full_name, email")
            .in("id", buyerIds),
          supabase
            .from("trilovations")
            .select("id, name")
            .in("id", trilovationIds),
        ]);

      const seller = sellersResult.data?.[0] || null;
      const buyer = buyersResult.data?.[0] || null;
      const trilovation = trilovationsResult.data?.[0] || null;

      return NextResponse.json({
        ...updatedRequest,
        seller,
        buyer,
        trilovation,
        transfer_result: transferResult,
      });
    } else {
      // Reject or cancel - just update status using a SECURITY DEFINER function
      const newStatus = action === "reject" ? "REJECTED" : "CANCELLED";

      // Update the status directly (service role should bypass RLS for UPDATE)
      const { error: updateError } = await supabase
        .from("holding_sale_requests")
        .update({
          status: newStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", requestId);

      if (updateError) {
        console.error("Error updating sale request:", updateError);
        return NextResponse.json(
          { error: "Failed to update sale request" },
          { status: 500 }
        );
      }

      // Fetch the updated request using user's JWT token (RLS allows access)
      const authHeader = request.headers.get("authorization");
      const userToken = authHeader?.startsWith("Bearer ")
        ? authHeader.substring(7)
        : null;
      const anonKey =
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";
      const userClient = userToken
        ? createClient<Database>(supabaseUrl, anonKey, {
            global: {
              headers: {
                Authorization: `Bearer ${userToken}`,
              },
            },
            auth: {
              persistSession: false,
              autoRefreshToken: false,
            },
          })
        : supabase;

      const { data: updatedRequest, error: fetchError } = await userClient
        .from("holding_sale_requests")
        .select("*")
        .eq("id", requestId)
        .single();

      if (fetchError || !updatedRequest) {
        console.error("Error fetching updated request:", fetchError);
        return NextResponse.json(
          { error: "Update completed but failed to fetch updated request" },
          { status: 500 }
        );
      }

      // Fetch related data separately
      const sellerIds = [updatedRequest.seller_id];
      const buyerIds = [updatedRequest.buyer_id];
      const trilovationIds = [updatedRequest.trilovation_id];

      const [sellersResult, buyersResult, trilovationsResult] =
        await Promise.all([
          supabase
            .from("users")
            .select("id, full_name, email")
            .in("id", sellerIds),
          supabase
            .from("users")
            .select("id, full_name, email")
            .in("id", buyerIds),
          supabase
            .from("trilovations")
            .select("id, name")
            .in("id", trilovationIds),
        ]);

      const seller = sellersResult.data?.[0] || null;
      const buyer = buyersResult.data?.[0] || null;
      const trilovation = trilovationsResult.data?.[0] || null;

      return NextResponse.json({
        ...updatedRequest,
        seller,
        buyer,
        trilovation,
      });
    }
  } catch (error) {
    console.error("Error in PATCH /api/holding-sale-requests/[id]:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Internal server error",
      },
      { status: 500 }
    );
  }
}
