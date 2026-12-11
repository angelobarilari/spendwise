export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      account_deletion_jobs: {
        Row: {
          account_id: string;
          attempts: number;
          completed_at: string | null;
          last_error: string | null;
          next_attempt_at: string;
          requested_at: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          attempts?: number;
          completed_at?: string | null;
          last_error?: string | null;
          next_attempt_at?: string;
          requested_at?: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          account_id?: string;
          attempts?: number;
          completed_at?: string | null;
          last_error?: string | null;
          next_attempt_at?: string;
          requested_at?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      api_rate_limit_buckets: {
        Row: {
          account_id: string;
          bucket: string;
          request_count: number;
          window_started_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          bucket: string;
          request_count: number;
          window_started_at: string;
        };
        Update: {
          account_id?: string;
          bucket?: string;
          request_count?: number;
          window_started_at?: string;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          account_id: string;
          action: string;
          actor_uid: string;
          created_at: string;
          details: NonNullable<Json>;
          entity_id: string | null;
          entity_type: string | null;
          id: string;
          request_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          action: string;
          actor_uid: string;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type?: string | null;
          id: string;
          request_id?: string | null;
        };
        Update: {
          account_id?: string;
          action?: string;
          actor_uid?: string;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type?: string | null;
          id?: string;
          request_id?: string | null;
        };
        Relationships: [];
      };
      deletion_tombstones: {
        Row: {
          account_id: string;
          deleted_at: string;
          reason: string;
          retain_until: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          deleted_at?: string;
          reason: string;
          retain_until: string;
        };
        Update: {
          account_id?: string;
          deleted_at?: string;
          reason?: string;
          retain_until?: string;
        };
        Relationships: [];
      };
      idempotency_records: {
        Row: {
          account_id: string;
          created_at: string;
          key_hash: string;
          operation: string;
          request_hash: string;
          response_body: NonNullable<Json>;
          response_status: number;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          created_at?: string;
          key_hash: string;
          operation: string;
          request_hash: string;
          response_body: NonNullable<Json>;
          response_status: number;
        };
        Update: {
          account_id?: string;
          created_at?: string;
          key_hash?: string;
          operation?: string;
          request_hash?: string;
          response_body?: NonNullable<Json>;
          response_status?: number;
        };
        Relationships: [];
      };
      recurrences: {
        Row: {
          account_id: string;
          anchor_date: string;
          created_at: string;
          currency: string;
          description: string;
          end_date: string | null;
          expected_amount_minor: number;
          frequency: string;
          id: string;
          note: string | null;
          start_date: string;
          status: string;
          twice_monthly_days: number[] | null;
          type: string;
          updated_at: string;
          version: number;
          wallet_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          anchor_date: string;
          created_at?: string;
          currency: string;
          description: string;
          end_date?: string | null;
          expected_amount_minor: number;
          frequency: string;
          id: string;
          note?: string | null;
          start_date: string;
          status?: string;
          twice_monthly_days?: number[] | null;
          type: string;
          updated_at?: string;
          version?: number;
          wallet_id: string;
        };
        Update: {
          account_id?: string;
          anchor_date?: string;
          created_at?: string;
          currency?: string;
          description?: string;
          end_date?: string | null;
          expected_amount_minor?: number;
          frequency?: string;
          id?: string;
          note?: string | null;
          start_date?: string;
          status?: string;
          twice_monthly_days?: number[] | null;
          type?: string;
          updated_at?: string;
          version?: number;
          wallet_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recurrences_account_id_wallet_id_currency_fkey";
            columns: ["account_id", "wallet_id", "currency"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["account_id", "id", "currency"];
          },
        ];
      };
      reserves: {
        Row: {
          account_id: string;
          amount_minor: number;
          label: string | null;
          updated_at: string;
          version: number;
          wallet_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          amount_minor: number;
          label?: string | null;
          updated_at?: string;
          version?: number;
          wallet_id: string;
        };
        Update: {
          account_id?: string;
          amount_minor?: number;
          label?: string | null;
          updated_at?: string;
          version?: number;
          wallet_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reserves_account_id_wallet_id_fkey";
            columns: ["account_id", "wallet_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["account_id", "id"];
          },
        ];
      };
      transaction_adjustments: {
        Row: {
          account_id: string;
          action: string;
          actor_uid: string;
          after_confirmed_amount_minor: number | null;
          after_effective_date: string | null;
          before_confirmed_amount_minor: number;
          before_effective_date: string;
          created_at: string;
          id: string;
          idempotency_key_hash: string | null;
          prior_version: number;
          reason: string | null;
          request_id: string | null;
          transaction_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          action: string;
          actor_uid: string;
          after_confirmed_amount_minor?: number | null;
          after_effective_date?: string | null;
          before_confirmed_amount_minor: number;
          before_effective_date: string;
          created_at?: string;
          id: string;
          idempotency_key_hash?: string | null;
          prior_version: number;
          reason?: string | null;
          request_id?: string | null;
          transaction_id: string;
        };
        Update: {
          account_id?: string;
          action?: string;
          actor_uid?: string;
          after_confirmed_amount_minor?: number | null;
          after_effective_date?: string | null;
          before_confirmed_amount_minor?: number;
          before_effective_date?: string;
          created_at?: string;
          id?: string;
          idempotency_key_hash?: string | null;
          prior_version?: number;
          reason?: string | null;
          request_id?: string | null;
          transaction_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transaction_adjustments_account_id_transaction_id_fkey";
            columns: ["account_id", "transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["account_id", "id"];
          },
        ];
      };
      transactions: {
        Row: {
          account_id: string;
          confirmed_amount_minor: number | null;
          confirmed_at: string | null;
          created_at: string;
          currency: string;
          description: string;
          due_date: string;
          effective_date: string | null;
          expected_amount_minor: number;
          id: string;
          note: string | null;
          occurrence_id: string | null;
          recurrence_id: string | null;
          reversed_by_adjustment_id: string | null;
          same_day_snapshot_acknowledged_at: string | null;
          status: string;
          type: string;
          updated_at: string;
          version: number;
          wallet_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          confirmed_amount_minor?: number | null;
          confirmed_at?: string | null;
          created_at?: string;
          currency: string;
          description: string;
          due_date: string;
          effective_date?: string | null;
          expected_amount_minor: number;
          id: string;
          note?: string | null;
          occurrence_id?: string | null;
          recurrence_id?: string | null;
          reversed_by_adjustment_id?: string | null;
          same_day_snapshot_acknowledged_at?: string | null;
          status: string;
          type: string;
          updated_at?: string;
          version?: number;
          wallet_id: string;
        };
        Update: {
          account_id?: string;
          confirmed_amount_minor?: number | null;
          confirmed_at?: string | null;
          created_at?: string;
          currency?: string;
          description?: string;
          due_date?: string;
          effective_date?: string | null;
          expected_amount_minor?: number;
          id?: string;
          note?: string | null;
          occurrence_id?: string | null;
          recurrence_id?: string | null;
          reversed_by_adjustment_id?: string | null;
          same_day_snapshot_acknowledged_at?: string | null;
          status?: string;
          type?: string;
          updated_at?: string;
          version?: number;
          wallet_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_recurrence_id_currency_fkey";
            columns: ["account_id", "recurrence_id", "currency"];
            isOneToOne: false;
            referencedRelation: "recurrences";
            referencedColumns: ["account_id", "id", "currency"];
          },
          {
            foreignKeyName: "transactions_account_id_wallet_id_currency_fkey";
            columns: ["account_id", "wallet_id", "currency"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["account_id", "id", "currency"];
          },
          {
            foreignKeyName: "transactions_reversal_adjustment_fk";
            columns: ["account_id", "id", "reversed_by_adjustment_id"];
            isOneToOne: false;
            referencedRelation: "transaction_adjustments";
            referencedColumns: ["account_id", "transaction_id", "id"];
          },
        ];
      };
      wallets: {
        Row: {
          account_id: string;
          created_at: string;
          currency: string;
          id: string;
          name: string;
          opening_balance_minor: number;
          snapshot_at_utc: string | null;
          snapshot_local_date: string;
          snapshot_local_date_time: string | null;
          snapshot_time_zone: string | null;
          time_zone: string;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          created_at?: string;
          currency: string;
          id: string;
          name: string;
          opening_balance_minor: number;
          snapshot_at_utc?: string | null;
          snapshot_local_date: string;
          snapshot_local_date_time?: string | null;
          snapshot_time_zone?: string | null;
          time_zone: string;
          updated_at?: string;
          version?: number;
        };
        Update: {
          account_id?: string;
          created_at?: string;
          currency?: string;
          id?: string;
          name?: string;
          opening_balance_minor?: number;
          snapshot_at_utc?: string | null;
          snapshot_local_date?: string;
          snapshot_local_date_time?: string | null;
          snapshot_time_zone?: string | null;
          time_zone?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      account_access_is_active: { Args: Record<PropertyKey, never>; Returns: boolean };
      account_export_data: { Args: Record<PropertyKey, never>; Returns: Json };
      account_import: {
        Args: {
          p_adjustments: Json;
          p_audit_id: string;
          p_format_version: number;
          p_recurrences: Json;
          p_request_id: string;
          p_transactions: Json;
          p_wallet: Json;
        };
        Returns: Json;
      };
      claim_account_deletion_jobs: {
        Args: { p_batch_size: number };
        Returns: {
          account_id: string;
          attempts: number;
        }[];
      };
      cleanup_expired_deletion_tombstones: { Args: Record<PropertyKey, never>; Returns: number };
      complete_account_deletion: { Args: { p_account_id: string }; Returns: boolean };
      consume_api_rate_limit: {
        Args: { p_bucket: string };
        Returns: {
          allowed: boolean;
          retry_after_seconds: number;
        }[];
      };
      financial_overview_data: { Args: Record<PropertyKey, never>; Returns: Json };
      prepare_account_deletion: { Args: { p_account_id: string }; Returns: boolean };
      recurrence_create: {
        Args: {
          p_anchor_date: string;
          p_currency: string;
          p_description: string;
          p_end_date: string;
          p_end_date_provided: boolean;
          p_expected_amount_minor: number;
          p_frequency: string;
          p_id: string;
          p_key_hash: string;
          p_note: string;
          p_note_provided: boolean;
          p_request_hash: string;
          p_start_date: string;
          p_twice_monthly_days: number[];
          p_twice_monthly_days_provided: boolean;
          p_type: string;
        };
        Returns: Json;
      };
      recurrence_update: {
        Args: {
          p_audit_id: string;
          p_expected_transactions: Json;
          p_expected_version: number;
          p_id: string;
          p_key_hash: string;
          p_occurrence_updates: Json;
          p_payload: Json;
          p_request_hash: string;
          p_request_id: string;
          p_today: string;
        };
        Returns: Json;
      };
      replay_account_deletions: { Args: { p_registry: Json }; Returns: number };
      request_account_deletion: {
        Args: { p_audit_id: string; p_request_id: string };
        Returns: Json;
      };
      reserve_update: {
        Args: {
          p_amount_minor: number;
          p_expected_version: number;
          p_key_hash: string;
          p_label: string;
          p_label_provided: boolean;
          p_request_hash: string;
        };
        Returns: Json;
      };
      retry_account_deletion: {
        Args: { p_account_id: string; p_error_code: string; p_retry_after_seconds: number };
        Returns: boolean;
      };
      transaction_create: {
        Args: {
          p_confirmed_amount_minor: number;
          p_confirmed_fields_provided: boolean;
          p_currency: string;
          p_description: string;
          p_due_date: string;
          p_effective_date: string;
          p_expected_amount_minor: number;
          p_id: string;
          p_key_hash: string;
          p_note: string;
          p_note_provided: boolean;
          p_occurrence_id: string;
          p_recurrence_id: string;
          p_recurrence_provided: boolean;
          p_request_hash: string;
          p_same_day_snapshot_acknowledged: boolean;
          p_status: string;
          p_type: string;
        };
        Returns: Json;
      };
      transaction_mutate: {
        Args: {
          p_audit_id: string;
          p_id: string;
          p_key_hash: string;
          p_operation: string;
          p_payload: Json;
          p_request_hash: string;
          p_request_id: string;
        };
        Returns: Json;
      };
      wallet_create: {
        Args: {
          p_currency: string;
          p_id: string;
          p_key_hash: string;
          p_name: string;
          p_opening_balance_minor: number;
          p_request_hash: string;
          p_snapshot_at_utc: string;
          p_snapshot_local_date: string;
          p_snapshot_local_date_time: string;
          p_snapshot_time_zone: string;
          p_time_zone: string;
        };
        Returns: Json;
      };
      wallet_update: {
        Args: {
          p_expected_version: number;
          p_key_hash: string;
          p_name: string;
          p_name_provided: boolean;
          p_request_hash: string;
          p_time_zone: string;
          p_time_zone_provided: boolean;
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
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
