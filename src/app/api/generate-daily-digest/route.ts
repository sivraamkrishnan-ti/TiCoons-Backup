import { NextRequest, NextResponse } from "next/server";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { getTrilovationsInTrouble } from "@/lib/business-metrics/trilovations-in-trouble";
import { getTrilovationsShuttingDown } from "@/lib/business-metrics/trilovations-shutting-down";
import { getNewTrilovationsEstablished } from "@/lib/business-metrics/new-trilovations-established";
import { getTrilovationsReactivated } from "@/lib/business-metrics/trilovations-reactivated";
import { getRevenueGeneration } from "@/lib/business-metrics/revenue-generation";
import { getMilestoneAchievements } from "@/lib/business-metrics/milestone-achievements";
import { getNewMembersJoined } from "@/lib/business-metrics/new-members-joined";
import { getMembersLeft } from "@/lib/business-metrics/members-left";
import { getNewCEOAppointments } from "@/lib/business-metrics/new-ceo-appointments";
import { getCEORemovals } from "@/lib/business-metrics/ceo-removals";
import { getCEOHistoryEvents } from "@/lib/business-metrics/ceo-history-events";
import type { BusinessMetricResult } from "@/lib/business-metrics/types";
import { getActiveTrilovations } from "@/lib/data-access/trilovations";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

/**
 * Generate Daily Digest API Endpoint
 * ==================================
 * This API endpoint:
 * 1. Extracts business metrics from the database (focusing on yesterday's events and current status)
 * 2. Formats data into text summaries
 * 3. Uses LLM to create a polished daily digest
 *
 * Business Metrics:
 * - New Trilovations Established: Companies created yesterday
 * - Trilovations Shutting Down: Companies that closed yesterday
 * - Trilovations Reactivated: Companies that changed status to ACTIVE yesterday (excluding new ones)
 * - Revenue Generation: Companies that generated revenue yesterday
 * - Trilovations in Trouble: Current status of companies with critical runway
 * - Milestone Achievements: Milestones completed yesterday by active trilovations
 * - New Members Joined: TiCoons who joined trilovations yesterday
 * - Members Left: TiCoons who left trilovations yesterday
 * - New CEO Appointments: TiCoons appointed as CEO of a trilovation yesterday
 * - CEO Removals: TiCoons removed as CEO of a trilovation yesterday with reasons
 *
 * Usage: POST /api/generate-daily-digest
 * Body: { webhookUrl?: string }
 */

// Initialize AWS Bedrock client
const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

const DEFAULT_MODEL = "us.anthropic.claude-opus-4-20250514-v1:0";

/**
 * Call LLM to format the business metrics into a polished daily digest
 */
async function formatDigestWithLLM(
  allMetrics: BusinessMetricResult[],
  activeTrilovationsReference: string
): Promise<string> {
  const TIER1_METRICS = [
    "New Trilovations Established",
    "Trilovations Shutting Down",
    "Revenue Generation",
    "Trilovations in Trouble",
    "New CEO Appointments",
    "CEO Removals",
    "CEO History Events",
  ];

  // Heuristic to check if a metric has actual data, as we can't see the `data` property directly.
  // This checks if the summary starts with "No " or "0 ", which usually indicates no event.
  const hasData = (metric: BusinessMetricResult) => {
    const summary = metric.summary.toLowerCase();
    return !summary.startsWith("no ") && !summary.startsWith("0 ");
  };

  const tier1Metrics = allMetrics.filter(
    (m) => TIER1_METRICS.includes(m.metric) && hasData(m)
  );
  const tier2Metrics = allMetrics.filter(
    (m) => !TIER1_METRICS.includes(m.metric) && hasData(m)
  );

  const prompt = `You are Tico, the TiCoons news bearer. TiCoons is a virtual startup ecosystem in the company Trilogy Innovations (TI). Software engineers are TiCoons, they ventures are Trilovations. THe ecosystem has concepts of Revenue, Milestones, Daily Cost, and capital. TiCoons and investors can invest in Trilovations and earn a share of the revenue, which is earned when events in the revenue plan are completed. Before a Trilovations runs out of runway (if costs are  greater than revenue),the CEO needs to seek investment failing which the platform replaces the CEO. Lots of things can happen in TiCoon world.
  Today is ${new Date().toLocaleDateString("en-US", { weekday: "long" })}
  The most important events that occurred yesterday are:
  ${tier1Metrics
    .map((metric) => `**${metric.metric}**: ${metric.summary}`)
    .join("\n\n")}
  The other events that occurred yesterday are:
  ${tier2Metrics
    .map((metric) => `**${metric.metric}**: ${metric.summary}`)
    .join("\n\n")}

  Here is reference information about each current **ACTIVE Trilovation** (description, members, capital). You can leverage this context when crafting the digest, but you don't need to copy it verbatim – reference it to make the update richer, tag Trilovations or TiCoons where relevant, and keep the final output concise.

  ${activeTrilovationsReference}

  You need to create a concise, engaging digest that will be posted to a Google Chat room.

  === GOOGLE CHAT FORMATTING RULES ===
  • Google Chat supports only a limited subset of Markdown: **bold**, *italic*, monospace, ~~strikethrough~~, and hyphen (-) bullet lists.
  • DO NOT use heading markers (#, ##, etc.), HTML, code fences, tables, or any other unsupported markup.
  • Use emojis and **bold** text for section headers instead of markdown headings.
  • Keep bullet lists brief, use one-line items, and keep the entire message under 4000 characters.

  Make the tone playful and motivational. Spotlight the most important events first and feel free to omit minor updates if space is tight. Your aim is to evoke interest in TiCoons, to generate 
  excitement that Trilovations are doing well, to trigger healthy competition, to playfully tease and hold CEOs accountable. There is no need to mention the absense of events (eg No Trilovation started) unless they are important.
  `;

  try {
    const payload = {
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 2048,
      temperature: 0.5,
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
    console.log(`Prompt: ${prompt}`);
    const response = await bedrockClient.send(command);
    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
    console.log("Response body:", responseBody);
    const formattedDigest = responseBody.content?.[0]?.text;

    if (!formattedDigest) {
      throw new Error("No response content from LLM");
    }

    return formattedDigest;
  } catch (error) {
    console.error("Error formatting digest with LLM:", error);
    // Fallback to basic formatting if LLM fails
    const fallback = `TiCoons Daily Business Digest - ${new Date().toLocaleDateString()}

Executive Summary:
${allMetrics.map((m) => m.summary).join("\n")}

This digest was generated automatically. Please review the metrics above for any required actions.

--
TiCoons Business Intelligence`;
    return fallback;
  }
}

// Result returned by the Google Chat notification helper
type ChatNotificationResult = {
  success: boolean;
  status?: number;
  error?: string;
};

/**
 * Send the generated digest to a Google Chat webhook. Instead of swallowing
 * errors, this helper now returns a structured result so the caller can decide
 * how to surface failures without aborting the entire request.
 */
async function sendToGoogleChat(
  digest: string,
  webhookUrl: string
): Promise<ChatNotificationResult> {
  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify({ text: digest }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(
        `Google Chat webhook failed with status ${response.status}: ${errorBody}`
      );
      return {
        success: false,
        status: response.status,
        error: errorBody,
      };
    }

    console.log("Successfully sent digest to Google Chat.");
    return { success: true, status: response.status };
  } catch (error) {
    console.error("Error sending message to Google Chat:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Build a reference text block describing every ACTIVE trilovation with its
 * description, member names, and current capital. This is fed to the LLM as
 * context so it can weave richer stories.
 */
async function buildActiveTrilovationsReference(): Promise<string> {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      console.warn(
        "Missing Supabase environment variables – skipping active trilovations reference block."
      );
      return "";
    }

    const supabase = createClient<Database>(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // 1. Fetch all active trilovations (includes description & capital)
    const activeTrilovations = await getActiveTrilovations();

    if (activeTrilovations.length === 0) {
      return "No active trilovations found.";
    }

    // Define a helper type for the member query result once.
    type MemberRow = { users: { full_name: string } };

    // 2. For each trilovation fetch its members (names)
    const trilovationDetails = await Promise.all(
      activeTrilovations.map(async (t) => {
        const { data: membersData, error } = await supabase
          .from("ticoon_trilovations")
          .select("users!inner(full_name)")
          .eq("trilovation_id", t.id);

        if (error) {
          console.error(
            `Failed to fetch members for trilovation ${t.name}:`,
            error
          );
        }

        const members =
          (membersData as MemberRow[] | null)?.map((m) => m.users.full_name) ||
          [];

        const capital = t.current_funds ?? 0;
        const membersList =
          members.length > 0 ? members.join(", ") : "No members";
        const description = t.description ?? "No description";

        return `• ${t.name}: ${description}\n  Members (${members.length}): ${membersList}\n  Capital: $${capital.toLocaleString()}`;
      })
    );

    return trilovationDetails.join("\n\n");
  } catch (error) {
    console.error(
      "Error building active trilovations reference for LLM:",
      error
    );
    return "";
  }
}

export async function POST(request: NextRequest) {
  try {
    console.log("Starting daily digest generation...");

    // Parse request body for optional webhook URL to override env
    const body = await request.json().catch(() => ({}));
    const webhookUrlFromRequest = body.webhookUrl as string | undefined;

    const webhookUrl =
      webhookUrlFromRequest || process.env.GOOGLE_CHAT_WEBHOOK_URL;

    console.log(
      "Webhook URL determined:",
      webhookUrl ? "Yes" : "No",
      webhookUrlFromRequest ? "(from request)" : "(from env)"
    );

    // Step 1: Extract business metrics
    console.log("Extracting business metrics...");
    const businessMetrics = await Promise.all([
      getTrilovationsInTrouble(),
      getTrilovationsShuttingDown(),
      getNewTrilovationsEstablished(),
      getTrilovationsReactivated(),
      getRevenueGeneration(),
      getMilestoneAchievements(),
      getNewMembersJoined(),
      getMembersLeft(),
      getNewCEOAppointments(),
      getCEORemovals(),
      getCEOHistoryEvents(),
      // Future metrics would be added here as parallel promises:
      // getInvestmentMetrics(),
    ]);

    console.log("Business metrics extracted:", businessMetrics.length);

    // Step 2a: Collect reference information about all active trilovations
    const activeTrilovationsRef = await buildActiveTrilovationsReference();

    // Step 2b: Format digest using LLM, now with the reference context
    const formattedDigest = await formatDigestWithLLM(
      businessMetrics,
      activeTrilovationsRef
    );

    console.log("Daily digest generated successfully");

    // Step 3: Send to Google Chat if webhook URL is available and capture the result
    let chatNotification: ChatNotificationResult | null = null;
    if (webhookUrl) {
      chatNotification = await sendToGoogleChat(formattedDigest, webhookUrl);
    }

    return NextResponse.json({
      success: true,
      digest: formattedDigest,
      metrics: businessMetrics,
      webhookUrl: webhookUrl || null,
      chatNotification,
      activeTrilovationsRef,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error generating daily digest:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Unknown error occurred",
        generatedAt: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
