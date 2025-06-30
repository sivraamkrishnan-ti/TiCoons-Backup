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

type Milestone = Database["public"]["Tables"]["milestones"]["Row"];

interface ReviewMilestoneRequest {
  milestone: Milestone;
}

interface ReviewMilestoneResponse {
  success: boolean;
  hasIssues: boolean;
  review: string;
  error?: string;
}

/**
 * Review Milestone API Endpoint
 * =============================
 * This API endpoint:
 * 1. Authenticates the user using Supabase
 * 2. Validates the milestone data
 * 3. Uses LLM to review the milestone and provide feedback
 * 4. Returns the review results
 *
 * Usage: POST /api/review-milestone
 * Body: { milestone: Milestone }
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

async function reviewMilestoneWithLLM(
  milestone: Milestone
): Promise<{ review: string; hasIssues: boolean }> {
  try {
    const prompt = `You are a business consultant reviewing a planned milestone for a startup company.  The company wants developers to focus on true value generated and not on busy-work and therefore wants the milestones to be written carefully, clearly stating the objective as value achieved. It wants to discourage these being like user stories.

Please review the provided milestone on the following parameters:
Title:
Does the title quantify an achievement based on real user adoption and verification that they benefited, rather than describe work done? 
  Bad example: "Login feature released"
  Good example: "25 users have logged in without help from support" Here the fact that 25 users have used the feature without help from support proves adoption and value
  Bad example: "Admins complete data analysis in under 5 minutes using dashboard filters." Not specific enough, doesn't specify how many or which admins.
  Good example: "At least 5 Admins complete data analysis in under 5 minutes using dashboard filters"
  Good example: "At least 5 Admins expressed satisfaction with the new dashboard filters"

Benefit: 
Does it provide a compelling reason for users to use the capability.

Role:
Does it describe a Role or the name of a person.
Bad example: User - could be any type of user
Good example: Sales staff
Good example: Michael
Bad example: Customer


Role:
Does it describe a Role or the name of a person.
Bad example: User - could be any type of user
Good example: Sales staff
Good example: Michael
Bad example: Customer

Overall:
Does it avoid feature creep and only include the most important capabilities that would benefit the role.

IMPORTANT: Start your response with either "✅ LOOKS GOOD" if the milestone is well-crafted with no major issues, or "⚠️ NEEDS IMPROVEMENT" if there are concerns that should be addressed.

Don't nit pick, look for major violations of the spirit of milestones as described above. Keep your response concise, opinionated, and actionable. Only discuss issues, there is no need to say what is fine or which checks pass.

The milestone is:
Title: ${milestone.title}
Beneficiary: ${milestone.beneficiary}
Benefit: ${milestone.benefit}
Due Date: ${new Date(milestone.due_date).toLocaleDateString()}
Status: ${milestone.completed ? "Completed" : "Pending"}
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

    console.log("Reviewing milestone with LLM...");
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
    console.error("Error reviewing milestone with LLM:", error);
    throw new Error("Service not available");
  }
}

export async function POST(
  request: NextRequest
): Promise<NextResponse<ReviewMilestoneResponse>> {
  try {
    console.log("Starting milestone review...");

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
    const body: ReviewMilestoneRequest = await request.json();
    const { milestone } = body;

    if (!milestone) {
      return NextResponse.json(
        {
          success: false,
          hasIssues: false,
          review: "",
          error: "Milestone data is required",
        },
        { status: 400 }
      );
    }

    // Step 3: Validate milestone structure
    const requiredFields = [
      "id",
      "title",
      "beneficiary",
      "benefit",
      "due_date",
      "trilovation_id",
    ];
    for (const field of requiredFields) {
      if (!milestone[field as keyof Milestone]) {
        return NextResponse.json(
          {
            success: false,
            hasIssues: false,
            review: "",
            error: `Missing required field: ${field}`,
          },
          { status: 400 }
        );
      }
    }

    // Step 4: Verify user has access to this milestone's trilovation
    const { data: ticoonTrilovation } = await supabase
      .from("ticoon_trilovations")
      .select("*")
      .eq("trilovation_id", milestone.trilovation_id)
      .eq("ticoon_id", userId)
      .single();

    const { data: investments } = await supabase
      .from("investments")
      .select("*")
      .eq("trilovation_id", milestone.trilovation_id)
      .eq("investor_id", userId);

    const hasAccess = Boolean(
      ticoonTrilovation || (investments && investments.length > 0)
    );

    if (!hasAccess) {
      return NextResponse.json(
        {
          success: false,
          hasIssues: false,
          review: "",
          error: "Access denied to this milestone",
        },
        { status: 403 }
      );
    }

    // Step 5: Generate review using LLM
    console.log("Generating milestone review...");
    const reviewResult = await reviewMilestoneWithLLM(milestone);

    console.log("Milestone review completed successfully");

    return NextResponse.json({
      success: true,
      hasIssues: reviewResult.hasIssues,
      review: reviewResult.review,
    });
  } catch (error) {
    console.error("Error reviewing milestone:", error);

    return NextResponse.json(
      {
        success: false,
        hasIssues: false,
        review: "",
        error:
          error instanceof Error ? error.message : "Unknown error occurred",
      },
      { status: 500 }
    );
  }
}
