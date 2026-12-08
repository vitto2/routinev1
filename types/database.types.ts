// Escrito à mão para refletir supabase/migrations/0001_init.sql.
// Quando o projeto Supabase estiver provisionado, substitua por:
//   npx supabase gen types typescript --project-id <id> > types/database.types.ts

export type HabitType = "build" | "avoid";
export type TrackingType = "checkbox" | "quantity" | "time";
export type ScheduleType =
  | "daily"
  | "weekdays"
  | "x_per_week"
  | "specific_date"
  | "interval";
export type TaskPriority = "low" | "medium" | "high";
export type InventoryStatus = "open" | "paused" | "closed";

export type FinanceKind = "income" | "expense";
export type FinancePaymentMethod = "pix" | "credit" | "debit" | "cash" | "boleto" | "transfer" | "other";
export type BillKind = "monthly" | "once";
export type RoutinePeriod = "morning" | "afternoon" | "evening" | "custom";
export type BankAccountKind = "checking" | "credit";
export type BankTransactionStatus = "new" | "linked" | "imported" | "ignored";
export type BankIgnoredReason = "card_payment" | "card_credit" | "rule" | "manual";

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          timezone: string;
          created_at: string;
          onboarded_at: string | null;
          last_digest_date: string | null;
          last_evening_date: string | null;
          last_review_date: string | null;
          last_nudge_key: string | null;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          timezone?: string;
          created_at?: string;
          onboarded_at?: string | null;
          last_digest_date?: string | null;
          last_evening_date?: string | null;
          last_review_date?: string | null;
          last_nudge_key?: string | null;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          timezone?: string;
          created_at?: string;
          onboarded_at?: string | null;
          last_digest_date?: string | null;
          last_evening_date?: string | null;
          last_review_date?: string | null;
          last_nudge_key?: string | null;
        };
        Relationships: [];
      };
      pillars: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          icon: string | null;
          color: string | null;
          description: string | null;
          sort_order: number;
          archived: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          icon?: string | null;
          color?: string | null;
          description?: string | null;
          sort_order?: number;
          archived?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["pillars"]["Insert"]>;
        Relationships: [];
      };
      habits: {
        Row: {
          id: string;
          user_id: string;
          pillar_id: string | null;
          name: string;
          description: string | null;
          habit_type: HabitType;
          tracking_type: TrackingType;
          target_value: number | null;
          target_unit: string | null;
          icon: string | null;
          color: string | null;
          active: boolean;
          archived_at: string | null;
          sort_order: number;
          reminder_time: string | null;
          last_reminded_date: string | null;
          challenge_days: number | null;
          challenge_start_date: string | null;
          routine_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          pillar_id?: string | null;
          name: string;
          description?: string | null;
          habit_type: HabitType;
          tracking_type: TrackingType;
          target_value?: number | null;
          target_unit?: string | null;
          icon?: string | null;
          color?: string | null;
          active?: boolean;
          archived_at?: string | null;
          sort_order?: number;
          reminder_time?: string | null;
          last_reminded_date?: string | null;
          challenge_days?: number | null;
          challenge_start_date?: string | null;
          routine_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["habits"]["Insert"]>;
        Relationships: [];
      };
      habit_schedules: {
        Row: {
          id: string;
          habit_id: string;
          schedule_type: ScheduleType;
          weekdays: number[] | null;
          frequency_target: number | null;
          interval_days: number | null;
          specific_date: string | null;
          start_date: string;
          end_date: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          habit_id: string;
          schedule_type: ScheduleType;
          weekdays?: number[] | null;
          frequency_target?: number | null;
          interval_days?: number | null;
          specific_date?: string | null;
          start_date?: string;
          end_date?: string | null;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["habit_schedules"]["Insert"]
        >;
        Relationships: [];
      };
      habit_logs: {
        Row: {
          id: string;
          habit_id: string;
          user_id: string;
          log_date: string;
          value: number | null;
          completed: boolean;
          note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          habit_id: string;
          user_id: string;
          log_date: string;
          value?: number | null;
          completed?: boolean;
          note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["habit_logs"]["Insert"]>;
        Relationships: [];
      };
      tasks: {
        Row: {
          id: string;
          user_id: string;
          pillar_id: string | null;
          title: string;
          description: string | null;
          due_date: string;
          due_time: string | null;
          priority: TaskPriority;
          completed: boolean;
          completed_at: string | null;
          reminded_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          pillar_id?: string | null;
          title: string;
          description?: string | null;
          due_date: string;
          due_time?: string | null;
          priority?: TaskPriority;
          completed?: boolean;
          completed_at?: string | null;
          reminded_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["tasks"]["Insert"]>;
        Relationships: [];
      };
      finance_entries: {
        Row: {
          id: string;
          user_id: string;
          kind: FinanceKind;
          description: string;
          amount_cents: number;
          category: string;
          payment_method: FinancePaymentMethod;
          occurred_on: string;
          installments_total: number | null;
          installment_current: number | null;
          recurring: boolean;
          note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          kind: FinanceKind;
          description: string;
          amount_cents: number;
          category: string;
          payment_method: FinancePaymentMethod;
          occurred_on: string;
          installments_total?: number | null;
          installment_current?: number | null;
          recurring?: boolean;
          note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["finance_entries"]["Insert"]>;
        Relationships: [];
      };
      inventories: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          status: InventoryStatus;
          created_at: string;
          closed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          status?: InventoryStatus;
          created_at?: string;
          closed_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["inventories"]["Insert"]>;
        Relationships: [];
      };
      inventory_items: {
        Row: {
          id: string;
          user_id: string;
          inventory_id: string;
          code: string;
          format: string;
          scanned_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          inventory_id: string;
          code: string;
          format: string;
          scanned_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["inventory_items"]["Insert"]>;
        Relationships: [];
      };
      finance_bills: {
        Row: {
          id: string;
          user_id: string;
          description: string;
          amount_cents: number;
          category: string;
          payment_method: FinancePaymentMethod;
          kind: BillKind;
          due_day: number | null;
          start_month: string | null;
          due_on: string | null;
          active: boolean;
          note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          description: string;
          amount_cents: number;
          category: string;
          payment_method: FinancePaymentMethod;
          kind: BillKind;
          due_day?: number | null;
          start_month?: string | null;
          due_on?: string | null;
          active?: boolean;
          note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["finance_bills"]["Insert"]>;
        Relationships: [];
      };
      finance_bill_payments: {
        Row: {
          id: string;
          user_id: string;
          bill_id: string;
          period: string;
          entry_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          bill_id: string;
          period: string;
          entry_id: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["finance_bill_payments"]["Insert"]>;
        Relationships: [];
      };
      bank_connections: {
        Row: {
          id: string;
          user_id: string;
          provider: string;
          institution: string;
          item_id: string;
          item_status: string | null;
          last_error: string | null;
          consent_expires_at: string | null;
          last_synced_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          provider?: string;
          institution?: string;
          item_id: string;
          item_status?: string | null;
          last_error?: string | null;
          consent_expires_at?: string | null;
          last_synced_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["bank_connections"]["Insert"]>;
        Relationships: [];
      };
      bank_transactions: {
        Row: {
          id: string;
          user_id: string;
          connection_id: string | null;
          external_id: string;
          account_kind: BankAccountKind;
          kind: FinanceKind;
          amount_cents: number;
          occurred_on: string;
          description: string;
          category: string;
          payment_method: FinancePaymentMethod;
          installment_label: string | null;
          status: BankTransactionStatus;
          ignored_reason: BankIgnoredReason | null;
          entry_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          connection_id?: string | null;
          external_id: string;
          account_kind: BankAccountKind;
          kind: FinanceKind;
          amount_cents: number;
          occurred_on: string;
          description: string;
          category: string;
          payment_method: FinancePaymentMethod;
          installment_label?: string | null;
          status?: BankTransactionStatus;
          ignored_reason?: BankIgnoredReason | null;
          entry_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["bank_transactions"]["Insert"]>;
        Relationships: [];
      };
      bank_rules: {
        Row: {
          id: string;
          user_id: string;
          match_text: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          match_text: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["bank_rules"]["Insert"]>;
        Relationships: [];
      };
      routines: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          period: RoutinePeriod;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          period?: RoutinePeriod;
          sort_order?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["routines"]["Insert"]>;
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent?: string | null;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["push_subscriptions"]["Insert"]
        >;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
