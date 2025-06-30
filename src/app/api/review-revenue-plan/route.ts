import { NextRequest, NextResponse } from "next/server";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

// Initialize AWS Bedrock client
const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

const DEFAULT_MODEL = "us.anthropic.claude-opus-4-20250514-v1:0";

// Initialize Supabase client with service role key for server-side operations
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

interface ReviewRevenuePlanRequest {
  revenuePlan: string;
  trilovationId: string;
}

interface ReviewRevenuePlanResponse {
  success: boolean;
  hasIssues: boolean;
  review: string;
  error?: string;
}

/**
 * Review Revenue Plan API Endpoint
 * ================================
 * This API endpoint:
 * 1. Authenticates the user using Supabase
 * 2. Validates the revenue plan data
 * 3. Uses LLM to review the revenue plan and provide feedback
 * 4. Returns the review results
 *
 * Usage: POST /api/review-revenue-plan
 * Body: { revenuePlan: string, trilovationId: string }
 * Headers: Authorization: Bearer <jwt_token>
 */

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

async function reviewRevenuePlanWithLLM(
  revenuePlan: string
): Promise<{ review: string; hasIssues: boolean }> {
  try {
    const prompt = `Check the revenue plan on only these parameters, don't use any other context.

    - Every revenue entry should contain a $ value, a clear description of exactly what event will trigger the revenue disbursement.
    - If "Gave Rahul some news about the Trilovation, that he felt worthy of sharing across Trilogy [Submitted before Monday 9am IST] - $500" or an equivalent is missing, then suggest that it can be added.
    - If "Each public post about the Trilovation - $500" or equivalent is missing, then suggest that it can be added.
IMPORTANT: Start your response with either "✅ LOOKS GOOD" if the revenue plan is well-crafted with clear revenue streams, realistic projections, and actionable steps, or "⚠️ NEEDS IMPROVEMENT" if there are significant concerns that should be addressed.

Note that you may not have context of the Trilovation and may not  understabd teerns and jargon, so review considering that and only flag things that your are sure are incorrect. Keep your response concise, actionable, and constructive. Only discuss issues that need attention - there's no need to praise what's working well.

The revenue plan to review is:

${revenuePlan}
`;

    const payload = {
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 512,
      temperature: 0.3,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    };

    const command = new InvokeModelCommand({
      modelId: DEFAULT_MODEL,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify(payload),
    });

    console.log("Reviewing revenue plan with LLM...");
    const response = await bedrockClient.send(command);
    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
    const review = responseBody.content?.[0]?.text;

    if (!review) {
      throw new Error("No response content from LLM");
    }

    // Determine if there are issues based on the response
    const hasIssues = review.includes("⚠️ NEEDS IMPROVEMENT");

    return { review, hasIssues };
  } catch (error) {
    console.error("Error reviewing revenue plan with LLM:", error);
    throw new Error("Service not available");
  }
}

export async function POST(
  request: NextRequest
): Promise<NextResponse<ReviewRevenuePlanResponse>> {
  try {
    console.log("Starting revenue plan review...");

    // Step 1: Authenticate user
    const userId = await authenticateUser(request);
    if (!userId) {
      return NextResponse.json(
        {
          success: false,
          hasIssues: false,
          review: "",
          error: "Authentication required",
        },
        { status: 401 }
      );
    }

    // Step 2: Parse request body
    const body: ReviewRevenuePlanRequest = await request.json();
    const { revenuePlan, trilovationId } = body;

    if (!revenuePlan || !trilovationId) {
      return NextResponse.json(
        {
          success: false,
          hasIssues: false,
          review: "",
          error: "Revenue plan content and trilovation ID are required",
        },
        { status: 400 }
      );
    }

    if (revenuePlan.trim().length < 10) {
      return NextResponse.json(
        {
          success: false,
          hasIssues: false,
          review: "",
          error: "Revenue plan is too short to review meaningfully",
        },
        { status: 400 }
      );
    }

    // Step 3: Verify user has access to this trilovation
    const { data: ticoonTrilovation } = await supabase
      .from("ticoon_trilovations")
      .select("*")
      .eq("trilovation_id", trilovationId)
      .eq("ticoon_id", userId)
      .single();

    // Check if user is admin
    const { data: userProfile } = await supabase
      .from("users")
      .select("role")
      .eq("id", userId)
      .single();

    const isAdmin = userProfile?.role === "admin";
    const hasAccess = Boolean(ticoonTrilovation) || isAdmin;

    if (!hasAccess) {
      return NextResponse.json(
        {
          success: false,
          hasIssues: false,
          review: "",
          error:
            "Access denied. Only TiCoons and Admins can review revenue plans for this trilovation.",
        },
        { status: 403 }
      );
    }

    // Step 4: Review with LLM
    const { review, hasIssues } = await reviewRevenuePlanWithLLM(revenuePlan);

    console.log("Revenue plan review completed successfully");
    return NextResponse.json({
      success: true,
      hasIssues,
      review,
    });
  } catch (error) {
    console.error("Error in revenue plan review API:", error);
    return NextResponse.json(
      {
        success: false,
        hasIssues: false,
        review: "",
        error: error instanceof Error ? error.message : "Internal server error",
      },
      { status: 500 }
    );
  }
}
