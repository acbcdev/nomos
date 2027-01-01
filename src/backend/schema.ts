// Generated from supabase/migrations/00_initial.sql.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Schema = {
  public: {
    Tables: {
      account_items: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          account_id: string;
          product_id: string;
          name: string;
          price: number;
          sale_mode: string;
          quantity: number | null;
          amount: number;
          ready_quantity: number;
          delivered_quantity: number;
          cancelled_quantity: number;
          charged_quantity: number | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      accounts: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          name: string;
          table_id: string | null;
          mode: string;
          status: string;
          cash_entry_mode: string;
          payment_timing: string;
          service_tracking: boolean;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      businesses: {
        Row: {
          id: string;
          name: string;
          accent: string;
          currency: string;
          locale: string;
          time_zone: string;
          day_start: string;
          modules: string[];
          payment_methods: string[];
          nequi_account: string;
          breb_key: string;
          cash_entry_mode: string;
          counter_payment_timing: string;
          takeout_payment_timing: string;
          counter_service_tracking: boolean;
          takeout_service_tracking: boolean;
          refund_mode: string;
          areas: Json;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      cash_movements: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          cash_register_id: string;
          direction: string;
          amount: number;
          reason: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      cash_registers: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          opening_amount: number;
          counted_amount: number | null;
          closing_operation_id: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      expenses: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          amount: number;
          description: string;
          receipt_path: string | null;
          cash_register_id: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      inventory_items: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          name: string;
          kind: string;
          unit: string;
          product_id: string | null;
          active: boolean;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      inventory_movements: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          inventory_item_id: string;
          type: string;
          quantity: number;
          cost: number | null;
          package_quantity: number | null;
          package_content: number | null;
          expense_id: string | null;
          account_item_id: string | null;
          reason: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      members: {
        Row: {
          id: string;
          business_id: string;
          user_id: string | null;
          email: string;
          name: string | null;
          permissions: string[];
          operation_id: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      notes: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          name: string;
          text: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      operations: {
        Row: {
          id: string;
          business_id: string;
          member_id: string;
          type: string;
          data: Json;
          recorded_at: string;
          received_at: string;
          operational_day: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      orders: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          number: number;
          customer_name: string;
          phone: string;
          due_date: string;
          due_time: string;
          note: string;
          products: Json;
          total: number;
          status: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      payments: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          account_id: string | null;
          order_id: string | null;
          cash_register_id: string;
          method: string;
          amount: number;
          received: number;
          reference: string;
          status: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      products: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          name: string;
          price: number;
          sale_mode: string;
          category: string | null;
          active: boolean;
          recipe_id: string | null;
          recipe_version: number | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      recipe_ingredients: {
        Row: {
          business_id: string;
          recipe_id: string;
          version: number;
          position: number;
          name: string;
          quantity: number;
          unit: string;
          inventory_item_id: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      recipes: {
        Row: {
          id: string;
          version: number;
          business_id: string;
          operation_id: string;
          name: string;
          description: string;
          yield_quantity: number | null;
          yield_unit: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      refunds: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          payment_id: string;
          cash_register_id: string;
          account_item_id: string | null;
          quantity: number | null;
          amount: number;
          reason: string;
          status: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      tables: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          name: string;
          shape: string;
          area: string | null;
          grid_col: number | null;
          grid_row: number | null;
          removed_at: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: {
      cash_register_balances: {
        Row: {
          id: string;
          business_id: string;
          counted_amount: number;
          expected_amount: number;
          difference: number;
        };
        Relationships: [];
      };
      member_names: {
        Row: {
          id: string;
          business_id: string;
          name: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      apply_operation: {
        Args: {
          p_id: string;
          p_business_id: string;
          p_type: string;
          p_data: Json;
          p_recorded_at: string;
        };
        Returns: undefined;
      };
      create_business: { Args: { p_name: string; p_member_name?: string }; Returns: string };
      enter_business: { Args: { p_name?: string }; Returns: string | null };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};

export type Row<Name extends keyof Schema["public"]["Tables"]> =
  Schema["public"]["Tables"][Name]["Row"];
