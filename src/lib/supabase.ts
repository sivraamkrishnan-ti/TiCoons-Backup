import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type Database = {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          role: "ticoon" | "investor" | "both";
          capital: number;
          created_at: string;
          updated_at: string;
        };
      };
      trilovations: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          weekly_cost: number;
          current_funds: number;
          total_revenue: number;
          created_at: string;
          updated_at: string;
        };
      };
      ticoon_trilovations: {
        Row: {
          id: string;
          ticoon_id: string;
          trilovation_id: string;
          ownership_percentage: number;
          created_at: string;
        };
      };
      investments: {
        Row: {
          id: string;
          investor_id: string;
          trilovation_id: string;
          amount: number;
          investment_date: string;
          created_at: string;
        };
      };
      revenue_entries: {
        Row: {
          id: string;
          trilovation_id: string;
          amount: number;
          entry_date: string;
          created_at: string;
        };
      };
    };
    Functions: {
      calculate_runway_weekdays: {
        Args: { trilovation_id: string };
        Returns: number;
      };
    };
  };
};
