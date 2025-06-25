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
import type { BusinessMetricResult } from "@/lib/business-metrics/types";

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
 *
 * Usage: POST /api/generate-daily-digest
 * Body: { webhookUrl?: string }
 */

// Initialize AWS Bedrock client
const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

const DEFAULT_MODEL = "us.anthropic.claude-3-7-sonnet-20250219-v1:0";

/**
 * Call LLM to format the business metrics into a polished daily digest
 */
async function formatDigestWithLLM(
  metrics: BusinessMetricResult[]
): Promise<string> {
  try {
    const metricsText = metrics
      .map((metric) => `${metric.metric}: ${metric.summary}`)
      .join("\n\n");

    const prompt = `You are a business intelligence assistant creating a daily digest for TiCoons platform executives. 

Here are today's key business metrics:

${metricsText}

Please format this into a professional, actionable daily business digest email. Use the following structure:
- Subject line suggestion
- Executive summary (2-3 sentences)
- Key metrics breakdown with clear action items
- Recommended next steps
- Sign off as "TiCoons Business Intelligence"

Keep it concise but informative. Use emojis sparingly for visual hierarchy. Focus on actionable insights.`;

    const payload = {
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 1024,
      temperature: 0.3, // Lower temperature for more consistent business communication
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

    console.log("Formatting digest with LLM...");
    const response = await bedrockClient.send(command);
    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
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
${metrics.map((m) => m.summary).join("\n")}

This digest was generated automatically. Please review the metrics above for any required actions.

--
TiCoons Business Intelligence`;
    return fallback;
  }
}

export async function POST(request: NextRequest) {
  try {
    console.log("Starting daily digest generation...");

    // Parse request body for optional webhook URL
    const body = await request.json().catch(() => ({}));
    const webhookUrl = body.webhookUrl as string | undefined;

    console.log("Webhook URL provided:", webhookUrl ? "Yes" : "No");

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
      // Future metrics would be added here as parallel promises:
      // getInvestmentMetrics(),
    ]);

    console.log("Business metrics extracted:", businessMetrics.length);

    // Step 2: Format digest using LLM
    console.log("Formatting digest with LLM...");
    const formattedDigest = await formatDigestWithLLM(businessMetrics);

    console.log("Daily digest generated successfully");

    // Future implementation: Send to webhook URL if provided
    if (webhookUrl) {
      console.log(
        `Webhook URL provided but not yet implemented: ${webhookUrl}`
      );
    }

    return NextResponse.json({
      success: true,
      digest: formattedDigest,
      metrics: businessMetrics,
      webhookUrl: webhookUrl || null,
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
