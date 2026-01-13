import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
// Use service role key if available, otherwise fall back to anon key for local dev
// The service role key allows bypassing RLS
const supabaseServiceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("Missing Supabase environment variables");
}

const supabase = createClient<Database>(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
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

interface CreateSaleRequestBody {
  trilovation_id: string;
  buyer_id: string;
  amount: number;
}

// POST /api/holding-sale-requests - Create a new sale request
export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const userId = await authenticateUser(request);
    if (!userId) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const body: CreateSaleRequestBody = await request.json();
    const { trilovation_id, buyer_id, amount } = body;

    // Validate input
    if (!trilovation_id || !buyer_id || !amount) {
      return NextResponse.json(
        { error: "Missing required fields: trilovation_id, buyer_id, amount" },
        { status: 400 }
      );
    }

    if (amount <= 0) {
      return NextResponse.json(
        { error: "Amount must be greater than 0" },
        { status: 400 }
      );
    }

    if (buyer_id === userId) {
      return NextResponse.json(
        { error: "Cannot create sale request to yourself" },
        { status: 400 }
      );
    }

    // Verify buyer exists
    const { data: buyer, error: buyerError } = await supabase
      .from("users")
      .select("id")
      .eq("id", buyer_id)
      .single();

    if (buyerError || !buyer) {
      return NextResponse.json({ error: "Buyer not found" }, { status: 404 });
    }

    // Verify seller has sufficient holdings
    const { data: holdings, error: holdingsError } = await supabase.rpc(
      "get_user_holdings",
      {
        p_user_id: userId,
        p_trilovation_id: trilovation_id,
      }
    );

    if (holdingsError) {
      console.error("Error fetching holdings:", holdingsError);
      return NextResponse.json(
        { error: "Failed to fetch holdings" },
        { status: 500 }
      );
    }

    if ((holdings || 0) < amount) {
      return NextResponse.json(
        {
          error: "Insufficient holdings",
          available: holdings || 0,
          requested: amount,
        },
        { status: 400 }
      );
    }

    // Create the sale request using RPC function (bypasses RLS)
    const { data, error } = await supabase.rpc("create_sale_request", {
      p_seller_id: userId,
      p_buyer_id: buyer_id,
      p_trilovation_id: trilovation_id,
      p_amount: amount,
    });

    if (error) {
      console.error("Error creating sale request:", error);
      return NextResponse.json(
        { error: error.message || "Failed to create sale request" },
        { status: 500 }
      );
    }

    return NextResponse.json(data, { status: 201 });
  } catch (error) {
    console.error("Error in POST /api/holding-sale-requests:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Internal server error",
      },
      { status: 500 }
    );
  }
}

// GET /api/holding-sale-requests - List sale requests
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const userId = await authenticateUser(request);
    if (!userId) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const role = searchParams.get("role"); // 'seller' or 'buyer'

    // Use RPC function to bypass RLS
    const { data: requests, error } = await supabase.rpc("get_sale_requests", {
      p_user_id: userId,
      p_status: status || null,
      p_role: role || null,
    });

    if (error) {
      console.error("Error fetching sale requests:", error);
      return NextResponse.json(
        {
          error: "Failed to fetch sale requests",
          details: error.message,
          code: error.code,
          hint: error.hint,
        },
        { status: 500 }
      );
    }

    if (!requests || requests.length === 0) {
      return NextResponse.json([]);
    }

    // Fetch related data separately
    const sellerIds = [
      ...new Set(
        requests.map((r) => r.seller_id).filter((id): id is string => !!id)
      ),
    ];
    const buyerIds = [
      ...new Set(
        requests.map((r) => r.buyer_id).filter((id): id is string => !!id)
      ),
    ];
    const trilovationIds = [
      ...new Set(
        requests.map((r) => r.trilovation_id).filter((id): id is string => !!id)
      ),
    ];

    // Handle empty arrays - Supabase .in() doesn't work well with empty arrays
    const [sellersResult, buyersResult, trilovationsResult] = await Promise.all(
      [
        sellerIds.length > 0
          ? supabase
              .from("users")
              .select("id, full_name, email")
              .in("id", sellerIds)
          : Promise.resolve({ data: [], error: null }),
        buyerIds.length > 0
          ? supabase
              .from("users")
              .select("id, full_name, email")
              .in("id", buyerIds)
          : Promise.resolve({ data: [], error: null }),
        trilovationIds.length > 0
          ? supabase
              .from("trilovations")
              .select("id, name")
              .in("id", trilovationIds)
          : Promise.resolve({ data: [], error: null }),
      ]
    );

    if (sellersResult.error || buyersResult.error || trilovationsResult.error) {
      console.error("Error fetching related data:", {
        sellers: sellersResult.error,
        buyers: buyersResult.error,
        trilovations: trilovationsResult.error,
      });
      return NextResponse.json(
        { error: "Failed to fetch related data" },
        { status: 500 }
      );
    }

    // Create lookup maps
    const sellersMap = new Map(
      (sellersResult.data || []).map((s) => [s.id, s])
    );
    const buyersMap = new Map((buyersResult.data || []).map((b) => [b.id, b]));
    const trilovationsMap = new Map(
      (trilovationsResult.data || []).map((t) => [t.id, t])
    );

    // Combine the data
    const result = requests.map((request) => ({
      ...request,
      seller: sellersMap.get(request.seller_id) || null,
      buyer: buyersMap.get(request.buyer_id) || null,
      trilovation: trilovationsMap.get(request.trilovation_id) || null,
    }));

    return NextResponse.json(result);
  } catch (error) {
    console.error("Error in GET /api/holding-sale-requests:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Internal server error",
      },
      { status: 500 }
    );
  }
}
