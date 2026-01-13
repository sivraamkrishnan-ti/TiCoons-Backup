export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          operationName?: string;
          query?: string;
          variables?: Json;
          extensions?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      audit_logs: {
        Row: {
          changed_at: string;
          changed_by: string | null;
          id: string;
          new_data: Json | null;
          old_data: Json | null;
          operation: string;
          record_id: string;
          table_name: string;
          transaction_id: number | null;
        };
        Insert: {
          changed_at?: string;
          changed_by?: string | null;
          id?: string;
          new_data?: Json | null;
          old_data?: Json | null;
          operation: string;
          record_id: string;
          table_name: string;
          transaction_id?: number | null;
        };
        Update: {
          changed_at?: string;
          changed_by?: string | null;
          id?: string;
          new_data?: Json | null;
          old_data?: Json | null;
          operation?: string;
          record_id?: string;
          table_name?: string;
          transaction_id?: number | null;
        };
        Relationships: [];
      };
      ceo_history: {
        Row: {
          created_at: string;
          event_reason: string | null;
          event_type: Database["public"]["Enums"]["ceo_event_type"];
          id: string;
          ticoon_relationship_id: string | null;
          trilovation_id: string;
          user_id: string | null;
        };
        Insert: {
          created_at?: string;
          event_reason?: string | null;
          event_type: Database["public"]["Enums"]["ceo_event_type"];
          id?: string;
          ticoon_relationship_id?: string | null;
          trilovation_id: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          event_reason?: string | null;
          event_type?: Database["public"]["Enums"]["ceo_event_type"];
          id?: string;
          ticoon_relationship_id?: string | null;
          trilovation_id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ceo_history_ticoon_relationship_id_fkey";
            columns: ["ticoon_relationship_id"];
            isOneToOne: false;
            referencedRelation: "ticoon_trilovations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ceo_history_trilovation_id_fkey";
            columns: ["trilovation_id"];
            isOneToOne: false;
            referencedRelation: "trilovations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ceo_history_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      cost_records: {
        Row: {
          amount: number;
          created_at: string | null;
          deduction_date: string;
          id: string;
          trilovation_id: string;
        };
        Insert: {
          amount: number;
          created_at?: string | null;
          deduction_date?: string;
          id?: string;
          trilovation_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string | null;
          deduction_date?: string;
          id?: string;
          trilovation_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cost_records_trilovation_id_fkey";
            columns: ["trilovation_id"];
            isOneToOne: false;
            referencedRelation: "trilovations";
            referencedColumns: ["id"];
          },
        ];
      };
      function_logs: {
        Row: {
          details: Json | null;
          error_message: string | null;
          execution_time: string | null;
          function_name: string;
          id: string;
          success: boolean;
        };
        Insert: {
          details?: Json | null;
          error_message?: string | null;
          execution_time?: string | null;
          function_name: string;
          id?: string;
          success: boolean;
        };
        Update: {
          details?: Json | null;
          error_message?: string | null;
          execution_time?: string | null;
          function_name?: string;
          id?: string;
          success?: boolean;
        };
        Relationships: [];
      };
      holding_sale_requests: {
        Row: {
          amount: number;
          buyer_id: string;
          created_at: string;
          id: string;
          seller_id: string;
          status: Database["public"]["Enums"]["holding_sale_status"];
          trilovation_id: string;
          updated_at: string;
        };
        Insert: {
          amount: number;
          buyer_id: string;
          created_at?: string;
          id?: string;
          seller_id: string;
          status?: Database["public"]["Enums"]["holding_sale_status"];
          trilovation_id: string;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          buyer_id?: string;
          created_at?: string;
          id?: string;
          seller_id?: string;
          status?: Database["public"]["Enums"]["holding_sale_status"];
          trilovation_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "holding_sale_requests_buyer_id_fkey";
            columns: ["buyer_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "holding_sale_requests_seller_id_fkey";
            columns: ["seller_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "holding_sale_requests_trilovation_id_fkey";
            columns: ["trilovation_id"];
            isOneToOne: false;
            referencedRelation: "trilovations";
            referencedColumns: ["id"];
          },
        ];
      };
      investments: {
        Row: {
          amount: number;
          created_at: string;
          id: string;
          investment_date: string;
          investor_id: string;
          status: Database["public"]["Enums"]["investment_status"];
          transferred_to_investment_id: string | null;
          trilovation_id: string;
        };
        Insert: {
          amount: number;
          created_at?: string;
          id?: string;
          investment_date?: string;
          investor_id: string;
          status?: Database["public"]["Enums"]["investment_status"];
          transferred_to_investment_id?: string | null;
          trilovation_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          id?: string;
          investment_date?: string;
          investor_id?: string;
          status?: Database["public"]["Enums"]["investment_status"];
          transferred_to_investment_id?: string | null;
          trilovation_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "investments_investor_id_fkey";
            columns: ["investor_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "investments_trilovation_id_fkey";
            columns: ["trilovation_id"];
            isOneToOne: false;
            referencedRelation: "trilovations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "investments_transferred_to_investment_id_fkey";
            columns: ["transferred_to_investment_id"];
            isOneToOne: false;
            referencedRelation: "investments";
            referencedColumns: ["id"];
          },
        ];
      };
      milestones: {
        Row: {
          beneficiary: string;
          benefit: string;
          completed: boolean;
          created_at: string;
          due_date: string;
          id: string;
          title: string;
          trilovation_id: string;
          updated_at: string;
        };
        Insert: {
          beneficiary: string;
          benefit: string;
          completed?: boolean;
          created_at?: string;
          due_date: string;
          id?: string;
          title: string;
          trilovation_id: string;
          updated_at?: string;
        };
        Update: {
          beneficiary?: string;
          benefit?: string;
          completed?: boolean;
          created_at?: string;
          due_date?: string;
          id?: string;
          title?: string;
          trilovation_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "milestones_trilovation_id_fkey";
            columns: ["trilovation_id"];
            isOneToOne: false;
            referencedRelation: "trilovations";
            referencedColumns: ["id"];
          },
        ];
      };
      revenue_distributions: {
        Row: {
          amount: number;
          created_at: string;
          id: string;
          revenue_entry_id: string;
          share_percentage: number;
          user_id: string;
        };
        Insert: {
          amount: number;
          created_at?: string;
          id?: string;
          revenue_entry_id: string;
          share_percentage: number;
          user_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          id?: string;
          revenue_entry_id?: string;
          share_percentage?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "revenue_distributions_revenue_entry_id_fkey";
            columns: ["revenue_entry_id"];
            isOneToOne: false;
            referencedRelation: "revenue_entries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "revenue_distributions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      revenue_entries: {
        Row: {
          amount: number;
          created_at: string;
          entry_date: string;
          id: string;
          trilovation_id: string;
        };
        Insert: {
          amount: number;
          created_at?: string;
          entry_date?: string;
          id?: string;
          trilovation_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          entry_date?: string;
          id?: string;
          trilovation_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "revenue_entries_trilovation_id_fkey";
            columns: ["trilovation_id"];
            isOneToOne: false;
            referencedRelation: "trilovations";
            referencedColumns: ["id"];
          },
        ];
      };
      ticoon_trilovations: {
        Row: {
          created_at: string;
          id: string;
          ticoon_id: string;
          trilovation_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          ticoon_id: string;
          trilovation_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          ticoon_id?: string;
          trilovation_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ticoon_trilovations_ticoon_id_fkey";
            columns: ["ticoon_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ticoon_trilovations_trilovation_id_fkey";
            columns: ["trilovation_id"];
            isOneToOne: false;
            referencedRelation: "trilovations";
            referencedColumns: ["id"];
          },
        ];
      };
      transfers: {
        Row: {
          amount: number;
          created_at: string;
          id: string;
          trilovation_id: string;
          updated_at: string | null;
          user_id: string;
        };
        Insert: {
          amount: number;
          created_at?: string;
          id?: string;
          trilovation_id: string;
          updated_at?: string | null;
          user_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          id?: string;
          trilovation_id?: string;
          updated_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transfers_trilovation_id_fkey";
            columns: ["trilovation_id"];
            isOneToOne: false;
            referencedRelation: "trilovations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transfers_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      trilovations: {
        Row: {
          ceo_id: string | null;
          created_at: string | null;
          current_funds: number;
          daily_cost: number;
          description: string | null;
          id: string;
          name: string;
          primary_repo: string | null;
          revenue_plan: string | null;
          status: Database["public"]["Enums"]["trilovation_status"];
          total_revenue: number;
        };
        Insert: {
          ceo_id?: string | null;
          created_at?: string | null;
          current_funds?: number;
          daily_cost?: number;
          description?: string | null;
          id?: string;
          name: string;
          primary_repo?: string | null;
          revenue_plan?: string | null;
          status?: Database["public"]["Enums"]["trilovation_status"];
          total_revenue?: number;
        };
        Update: {
          ceo_id?: string | null;
          created_at?: string | null;
          current_funds?: number;
          daily_cost?: number;
          description?: string | null;
          id?: string;
          name?: string;
          primary_repo?: string | null;
          revenue_plan?: string | null;
          status?: Database["public"]["Enums"]["trilovation_status"];
          total_revenue?: number;
        };
        Relationships: [
          {
            foreignKeyName: "fk_trilovations_ceo_id";
            columns: ["ceo_id"];
            isOneToOne: false;
            referencedRelation: "ticoon_trilovations";
            referencedColumns: ["id"];
          },
        ];
      };
      users: {
        Row: {
          capital: number;
          cost: number;
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          role: Database["public"]["Enums"]["user_role"];
          updated_at: string;
        };
        Insert: {
          capital?: number;
          cost?: number;
          created_at?: string;
          email: string;
          full_name: string;
          id?: string;
          role?: Database["public"]["Enums"]["user_role"];
          updated_at?: string;
        };
        Update: {
          capital?: number;
          cost?: number;
          created_at?: string;
          email?: string;
          full_name?: string;
          id?: string;
          role?: Database["public"]["Enums"]["user_role"];
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      recent_function_executions: {
        Row: {
          details: Json | null;
          duration_ms: string | null;
          error_message: string | null;
          execution_time: string | null;
          function_name: string | null;
          success: boolean | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      appoint_initial_ceo: {
        Args: {
          p_trilovation_id: string;
          p_ticoon_id?: string;
        };
        Returns: undefined;
      };
      calculate_runway_weekdays: {
        Args: {
          trilovation_id: string;
        };
        Returns: number;
      };
      create_trilovation_with_ceo: {
        Args: {
          p_name: string;
          p_description: string;
          p_status: Database["public"]["Enums"]["trilovation_status"];
          p_ceo_user_id: string;
          p_daily_cost?: number;
          p_current_funds?: number;
        };
        Returns: string;
      };
      get_ceo_candidates: {
        Args: {
          p_trilovation_id: string;
        };
        Returns: {
          user_id: string;
          full_name: string;
          email: string;
          relationship_id: string;
          is_current_ceo: boolean;
        }[];
      };
      get_recent_ceo_events: {
        Args: {
          p_limit?: number;
        };
        Returns: {
          id: string;
          trilovation_id: string;
          trilovation_name: string;
          user_full_name: string;
          event_type: string;
          event_reason: string;
          created_at: string;
          changed_by: string;
          changed_by_name: string;
        }[];
      };
      get_recent_executions: {
        Args: {
          p_function_name?: string;
          p_hours?: number;
        };
        Returns: {
          function_name: string;
          execution_time: string;
          success: boolean;
          error_message: string;
          duration_ms: string;
          details: Json;
        }[];
      };
      get_trilovation_ceo: {
        Args: {
          p_trilovation_id: string;
        };
        Returns: {
          user_id: string;
          full_name: string;
          email: string;
          relationship_id: string;
          appointed_at: string;
        }[];
      };
      get_trilovation_ceo_history: {
        Args: {
          p_trilovation_id: string;
        };
        Returns: {
          id: string;
          user_id: string;
          user_full_name: string;
          event_type: string;
          event_reason: string;
          created_at: string;
          changed_by: string;
          changed_at: string;
        }[];
      };
      get_trilovation_costs: {
        Args: {
          p_trilovation_id: string;
          p_start_date: string;
          p_end_date: string;
        };
        Returns: {
          total_cost: number;
          days_with_costs: number;
        }[];
      };
      get_user_ceo_history: {
        Args: {
          p_user_id: string;
        };
        Returns: {
          id: string;
          trilovation_id: string;
          trilovation_name: string;
          event_type: string;
          event_reason: string;
          created_at: string;
          changed_by: string;
          changed_at: string;
        }[];
      };
      get_user_holdings: {
        Args: {
          p_user_id: string;
          p_trilovation_id: string;
        };
        Returns: number;
      };
      handle_bankruptcy_ceo_removal: {
        Args: {
          p_trilovation_id: string;
          p_shortfall_amount: number;
        };
        Returns: undefined;
      };
      handle_ceo_succession_with_history: {
        Args: {
          p_trilovation_id: string;
          p_old_ceo_user_id: string;
          p_event_type: string;
          p_event_reason?: string;
        };
        Returns: string;
      };
      invoke_daily_costs_edge_function: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      is_user_ceo_of_active_trilovations: {
        Args: {
          p_user_id: string;
        };
        Returns: {
          trilovation_id: string;
          trilovation_name: string;
          relationship_id: string;
        }[];
      };
      make_investment: {
        Args: {
          p_investor_id: string;
          p_trilovation_id: string;
          p_amount: number;
        };
        Returns: Json;
      };
      process_trilovation_cost: {
        Args: {
          p_trilovation_id: string;
          p_amount: number;
          p_date: string;
        };
        Returns: undefined;
      };
      process_weekly_costs: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      record_revenue: {
        Args: {
          p_trilovation_id: string;
          p_amount: number;
        };
        Returns: undefined;
      };
      safe_user_role_change: {
        Args: {
          p_user_id: string;
          p_new_role: Database["public"]["Enums"]["user_role"];
          p_force?: boolean;
        };
        Returns: undefined;
      };
      transfer_ceo_role: {
        Args: {
          p_trilovation_id: string;
          p_new_ceo_ticoon_id: string;
        };
        Returns: undefined;
      };
      transfer_funds: {
        Args: {
          p_trilovation_id: string;
          p_amount: number;
          p_user_id: string;
        };
        Returns: Json;
      };
      transfer_holdings: {
        Args: {
          p_request_id: string;
        };
        Returns: Json;
      };
      validate_all_trilovation_ceos: {
        Args: Record<PropertyKey, never>;
        Returns: {
          trilovation_id: string;
          trilovation_name: string;
          status: string;
          issue_description: string;
        }[];
      };
    };
    Enums: {
      ceo_event_type:
        | "APPOINTED"
        | "REMOVED_BANKRUPTCY"
        | "REMOVED_SUCCESSION"
        | "REMOVED_MANUAL";
      holding_sale_status:
        | "PENDING"
        | "APPROVED"
        | "REJECTED"
        | "CANCELLED";
      investment_status: "ACTIVE" | "TRANSFERRED";
      trilovation_status:
        | "ACTIVE"
        | "PAUSED"
        | "ABANDONED"
        | "SOLD"
        | "INBACKLOG";
      user_role: "ticoon" | "investor" | "both" | "watcher" | "admin";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type PublicSchema = Database[Extract<keyof Database, "public">];

export type Tables<
  PublicTableNameOrOptions extends
    | keyof (PublicSchema["Tables"] & PublicSchema["Views"])
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof (Database[PublicTableNameOrOptions["schema"]]["Tables"] &
        Database[PublicTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? (Database[PublicTableNameOrOptions["schema"]]["Tables"] &
      Database[PublicTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : PublicTableNameOrOptions extends keyof (PublicSchema["Tables"] &
        PublicSchema["Views"])
    ? (PublicSchema["Tables"] &
        PublicSchema["Views"])[PublicTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  PublicTableNameOrOptions extends
    | keyof PublicSchema["Tables"]
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : PublicTableNameOrOptions extends keyof PublicSchema["Tables"]
    ? PublicSchema["Tables"][PublicTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  PublicTableNameOrOptions extends
    | keyof PublicSchema["Tables"]
    | { schema: keyof Database },
  TableName extends PublicTableNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = PublicTableNameOrOptions extends { schema: keyof Database }
  ? Database[PublicTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : PublicTableNameOrOptions extends keyof PublicSchema["Tables"]
    ? PublicSchema["Tables"][PublicTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  PublicEnumNameOrOptions extends
    | keyof PublicSchema["Enums"]
    | { schema: keyof Database },
  EnumName extends PublicEnumNameOrOptions extends { schema: keyof Database }
    ? keyof Database[PublicEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = PublicEnumNameOrOptions extends { schema: keyof Database }
  ? Database[PublicEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : PublicEnumNameOrOptions extends keyof PublicSchema["Enums"]
    ? PublicSchema["Enums"][PublicEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof PublicSchema["CompositeTypes"]
    | { schema: keyof Database },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof Database;
  }
    ? keyof Database[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof Database }
  ? Database[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof PublicSchema["CompositeTypes"]
    ? PublicSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;
