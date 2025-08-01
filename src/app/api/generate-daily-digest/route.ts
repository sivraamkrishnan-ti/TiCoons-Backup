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
 * Body: { 
 *   webhookUrl?: string,
 *   rawDetails?: boolean // Default: false. When true, formats raw data as bullet points without summarization
 * }
 */

// Initialize AWS Bedrock client
const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

const DEFAULT_MODEL = "us.anthropic.claude-sonnet-4-20250514-v1:0";
//const DEFAULT_MODEL = "us.anthropic.claude-3-7-sonnet-20250219-v1:0";

/**
 * Call LLM to format the business metrics into a polished daily digest
 */
async function formatDigestWithLLM(
  allMetrics: BusinessMetricResult[],
  activeTrilovationsReference: string,
  rawDetails: boolean = false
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

  let prompt: string;

  if (rawDetails) {
    // Raw details mode: just format all information as bullet points
    prompt = `You are formatting business metrics data for TiCoons (a virtual startup ecosystem). 
    
    Format ALL the following business metrics information as clear, organized bullet points. Do NOT summarize, rephrase, or omit any data. Present everything exactly as provided but in a neat, readable format.

    **Business Metrics Data:**
    ${allMetrics
      .map((metric) => `**${metric.metric}**: ${metric.summary}`)
      .join("\n\n")}

    === GOOGLE CHAT FORMATTING RULES ===
    • Google Chat supports only a limited subset of Markdown: *bold*, _italic_, monospace, ~~strikethrough~~, and hyphen (-) bullet lists.
    • DO NOT use heading markers (#, ##, etc.), HTML, code fences, tables, or any other unsupported markup.
    • Use emojis and *bold* text for section headers instead of markdown headings.
    • Keep bullet lists organized but include ALL provided information
    ================================

    Format this as comprehensive bullet points with clear sections. Include ALL data provided - do not summarize or omit anything.`;
  } else {
    // Original summarized digest mode
    prompt = `You are Tico, the TiCoons news bearer. TiCoons is a virtual startup ecosystem in the company Trilogy Innovations (TI). Software engineers are TiCoons, they ventures are Trilovations. THe ecosystem has concepts of Revenue, Milestones, Daily Cost, and capital. TiCoons and investors can invest in Trilovations and earn a share of the revenue, which is earned when events in the revenue plan are completed. Before a Trilovations runs out of runway (if costs are  greater than revenue),the CEO needs to seek investment failing which the platform replaces the CEO. Lots of things can happen in TiCoon world.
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

  You need to create a concise (150-200 words), engaging digest that will be posted to a Google Chat room.

  === GOOGLE CHAT FORMATTING RULES ===
  • Google Chat supports only a limited subset of Markdown: *bold*, _italic_, monospace, ~~strikethrough~~, and hyphen (-) bullet lists.
  • DO NOT use heading markers (#, ##, etc.), HTML, code fences, tables, or any other unsupported markup.
  • Use emojis and *bold* text for section headers instead of markdown headings.
  • Keep bullet lists brief, use one-line items
  ================================

  Make the tone playful and motivational. Go easy on the emoticons. Make it professional and not like a "wannabe viral" twitter post. Spotlight the most important events first and feel free to omit minor updates if space is tight. Your aim is to evoke interest in TiCoons, to generate excitement that Trilovations are doing well, to trigger healthy competition, to playfully tease and hold CEOs accountable. There is no need to mention the absense of events (eg No Trilovation started) unless they are important.
  `;
  }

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
    throw new Error("Failed to generate digest using the LLM", {
      cause: error,
    });
  }
}

// Result returned by the Google Chat notification helper
type ChatNotificationResult = {
  success: boolean;
  status?: number;
  error?: string;
};

/**
 * Send the generated digest to a Google Chat webhook. If the message exceeds
 * 32,000 bytes, it will be split into multiple messages. Returns a structured 
 * result so the caller can decide how to surface failures without aborting 
 * the entire request.
 */
async function sendToGoogleChat(
  digest: string,
  webhookUrl: string
): Promise<ChatNotificationResult> {
  const MAX_MESSAGE_SIZE = 32000; // Google Chat message size limit
  
  try {
    const digestBytes = new TextEncoder().encode(digest).length;
    
    if (digestBytes <= MAX_MESSAGE_SIZE) {
      // Single message - send as is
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
    } else {
      // Multiple messages - split the digest
      console.log(`Message size (${digestBytes} bytes) exceeds limit. Splitting into chunks...`);
      
      const chunks = splitMessageIntoChunks(digest, MAX_MESSAGE_SIZE);
      console.log(`Split into ${chunks.length} chunks`);
      
      // Send each chunk
      for (let i = 0; i < chunks.length; i++) {
        const chunkMessage = chunks.length > 1 
          ? `*Part ${i + 1}/${chunks.length}*\n\n${chunks[i]}`
          : chunks[i];
        
        const response = await fetch(webhookUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json; charset=UTF-8",
          },
          body: JSON.stringify({ text: chunkMessage }),
        });

        if (!response.ok) {
          const errorBody = await response.text();
          console.error(
            `Google Chat webhook failed for chunk ${i + 1} with status ${response.status}: ${errorBody}`
          );
          return {
            success: false,
            status: response.status,
            error: `Failed on chunk ${i + 1}/${chunks.length}: ${errorBody}`,
          };
        }
        
        // Small delay between messages to avoid rate limiting
        if (i < chunks.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }

      console.log(`Successfully sent ${chunks.length} message chunks to Google Chat.`);
      return { success: true, status: 200 };
    }
  } catch (error) {
    console.error("Error sending message to Google Chat:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Split a message into chunks that roughly fit within the character limit.
 * Simple approach: estimate ~1 byte per character and split accordingly.
 */
function splitMessageIntoChunks(message: string, maxBytes: number): string[] {
  // Simple estimation: assume ~1 byte per character, leave some buffer
  const maxChars = Math.floor(maxBytes * 0.8); // 20% buffer for safety
  
  if (message.length <= maxChars) {
    return [message];
  }
  
  const chunks: string[] = [];
  let currentIndex = 0;
  
  while (currentIndex < message.length) {
    let chunkEnd = currentIndex + maxChars;
    
    // If we're not at the end of the message, try to break at a newline
    if (chunkEnd < message.length) {
      const lastNewline = message.lastIndexOf('\n', chunkEnd);
      if (lastNewline > currentIndex) {
        chunkEnd = lastNewline;
      }
    }
    
    chunks.push(message.slice(currentIndex, chunkEnd).trim());
    currentIndex = chunkEnd + 1; // +1 to skip the newline
  }
  
  return chunks.filter(chunk => chunk.length > 0);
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

    // Parse request body for optional webhook URL and rawDetails parameter
    const body = await request.json().catch(() => ({}));
    const webhookUrlFromRequest = body.webhookUrl as string | undefined;
    const rawDetails = body.rawDetails === true; // Default to false

    const webhookUrl =
      webhookUrlFromRequest || process.env.GOOGLE_CHAT_WEBHOOK_URL;

    console.log(
      "Webhook URL determined:",
      webhookUrl ? "Yes" : "No",
      webhookUrlFromRequest ? "(from request)" : "(from env)"
    );
    console.log("Raw details mode:", rawDetails);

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
      activeTrilovationsRef,
      rawDetails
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
