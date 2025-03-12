import { beforeAll } from "vitest";
import dotenv from "dotenv";
import path from "path";

beforeAll(() => {
  // Load test environment variables
  dotenv.config({
    path: path.resolve(process.cwd(), ".env.test"),
  });

  // Verify environment variables are loaded
  const requiredEnvVars = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  ];

  for (const envVar of requiredEnvVars) {
    if (!process.env[envVar]) {
      throw new Error(`Missing required environment variable: ${envVar}`);
    }
  }
});
