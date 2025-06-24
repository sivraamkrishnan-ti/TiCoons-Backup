import { NextRequest, NextResponse } from "next/server";
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";

/**
 * LLM API Endpoint
 * ===============
 * This API endpoint:
 * 1. Accepts text input via query string parameter 'text'
 * 2. Calls AWS Bedrock Claude LLM with the provided text
 * 3. Returns the LLM response as JSON
 *
 * Usage: GET /api/llm?text=Your%20question%20here
 */

// Define AWS error metadata type
interface AWSError {
  $metadata?: {
    httpStatusCode?: number;
    requestId?: string;
  };
}

// Initialize AWS Bedrock client
const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || "us-east-1",
});

const DEFAULT_MODEL = "anthropic.claude-3-haiku-20240307-v1:0";

export async function GET(request: NextRequest) {
  try {
    // Extract text from query parameters
    const { searchParams } = new URL(request.url);
    const text = searchParams.get("text");

    if (!text) {
      return NextResponse.json(
        { error: "Missing 'text' parameter in query string" },
        { status: 400 }
      );
    }

    console.log(
      `Processing LLM request with text: ${text.substring(0, 100)}...`
    );

    // Prepare the Claude API payload
    const payload = {
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 1024,
      temperature: 0.7,
      messages: [
        {
          role: "user",
          content: text,
        },
      ],
    };

    // Create and send the Bedrock command
    const command = new InvokeModelCommand({
      modelId: DEFAULT_MODEL,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify(payload),
    });

    console.log("Sending request to AWS Bedrock...");
    const response = await bedrockClient.send(command);

    // Parse the response
    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
    const llmResponse = responseBody.content?.[0]?.text;

    if (!llmResponse) {
      throw new Error("No response content from LLM");
    }

    console.log("Successfully received LLM response");

    return NextResponse.json({
      success: true,
      input: text,
      response: llmResponse,
      model: DEFAULT_MODEL,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error calling LLM:", error);

    // Handle specific AWS errors
    if (error && typeof error === "object" && "$metadata" in error) {
      const metadata = (error as AWSError).$metadata;
      console.error(
        `AWS SDK Error - Status: ${metadata?.httpStatusCode}, RequestId: ${metadata?.requestId}`
      );
    }

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Unknown error occurred",
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    // Handle POST requests with JSON body
    const body = await request.json();
    const { text, model, temperature, maxTokens } = body;

    if (!text) {
      return NextResponse.json(
        { error: "Missing 'text' field in request body" },
        { status: 400 }
      );
    }

    console.log(
      `Processing LLM POST request with text: ${text.substring(0, 100)}...`
    );

    // Prepare the Claude API payload with optional parameters
    const payload = {
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: maxTokens || 1024,
      temperature: temperature || 0.7,
      messages: [
        {
          role: "user",
          content: text,
        },
      ],
    };

    // Create and send the Bedrock command
    const command = new InvokeModelCommand({
      modelId: model || DEFAULT_MODEL,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify(payload),
    });

    console.log("Sending POST request to AWS Bedrock...");
    const response = await bedrockClient.send(command);

    // Parse the response
    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
    const llmResponse = responseBody.content?.[0]?.text;

    if (!llmResponse) {
      throw new Error("No response content from LLM");
    }

    console.log("Successfully received LLM response");

    return NextResponse.json({
      success: true,
      input: text,
      response: llmResponse,
      model: model || DEFAULT_MODEL,
      parameters: {
        temperature: temperature || 0.7,
        maxTokens: maxTokens || 1024,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error calling LLM:", error);

    // Handle specific AWS errors
    if (error && typeof error === "object" && "$metadata" in error) {
      const metadata = (error as AWSError).$metadata;
      console.error(
        `AWS SDK Error - Status: ${metadata?.httpStatusCode}, RequestId: ${metadata?.requestId}`
      );
    }

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error ? error.message : "Unknown error occurred",
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
