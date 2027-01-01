// Public schema from Supabase CLI 3.4.0; unused generated helper exports omitted.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      business_members: {
        Row: { business_id: string; can_write: boolean; user_id: string; permissions: Json };
        Insert: { business_id: string; can_write?: boolean; user_id: string; permissions?: Json };
        Update: { business_id?: string; can_write?: boolean; user_id?: string; permissions?: Json };
        Relationships: [
          {
            foreignKeyName: "business_members_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "test_businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      test_businesses: {
        Row: {
          floor_areas: { name: string; cells: { col: number; row: number }[] }[];
          accent: string;
          cash_entry_mode: "exact" | "received";
          configuration_revision: number;
          counter_payment_timing: "before_service" | "after_service";
          takeout_payment_timing: "before_service" | "after_service";
          counter_service_tracking: boolean;
          takeout_service_tracking: boolean;
          refund_mode: "disabled" | "total_only" | "total_and_items";
          created_by: string;
          currency: string;
          enabled_modules: string[];
          first_amount_at: string | null;
          id: string;
          locale: string;
          name: string;
          offline_hard_limit_hours: number;
          offline_margin_hours: number;
          operational_day_start: string;
          time_zone: string;
        };
        Insert: {
          accent?: string;
          cash_entry_mode?: "exact" | "received";
          configuration_revision?: number;
          counter_payment_timing?: "before_service" | "after_service";
          takeout_payment_timing?: "before_service" | "after_service";
          counter_service_tracking?: boolean;
          takeout_service_tracking?: boolean;
          refund_mode?: "disabled" | "total_only" | "total_and_items";
          created_by: string;
          currency?: string;
          enabled_modules?: string[];
          first_amount_at?: string | null;
          id?: string;
          locale?: string;
          name: string;
          offline_hard_limit_hours?: number;
          offline_margin_hours?: number;
          operational_day_start?: string;
          time_zone?: string;
        };
        Update: {
          accent?: string;
          cash_entry_mode?: "exact" | "received";
          configuration_revision?: number;
          counter_payment_timing?: "before_service" | "after_service";
          takeout_payment_timing?: "before_service" | "after_service";
          counter_service_tracking?: boolean;
          takeout_service_tracking?: boolean;
          refund_mode?: "disabled" | "total_only" | "total_and_items";
          created_by?: string;
          currency?: string;
          enabled_modules?: string[];
          first_amount_at?: string | null;
          id?: string;
          locale?: string;
          name?: string;
          offline_hard_limit_hours?: number;
          offline_margin_hours?: number;
          operational_day_start?: string;
          time_zone?: string;
        };
        Relationships: [];
      };
      test_operations: {
        Row: {
          author_id: string;
          body: NonNullable<Json>;
          business_id: string;
          created_at: string;
          operation_id: string;
        };
        Insert: {
          author_id?: string;
          body: NonNullable<Json>;
          business_id: string;
          created_at?: string;
          operation_id: string;
        };
        Update: {
          author_id?: string;
          body?: NonNullable<Json>;
          business_id?: string;
          created_at?: string;
          operation_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "test_operations_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "test_businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      business_scheduled_orders: {
        Row: {
          id: string;
          business_id: string;
          number: number;
          customer_name: string;
          customer_phone: string;
          due_date: string;
          due_time: string;
          note: string;
          items: Json;
          total_minor_units: string;
          advance_minor_units: string;
          status: "pending" | "delivered";
          created_by: string;
          device_id: string;
          created_at: string;
          delivery_operation_id: string | null;
          delivered_by: string | null;
          delivered_at: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      business_products: {
        Row: {
          category: string | null;
          active: boolean;
          business_id: string;
          created_at: string;
          id: string;
          name: string;
          price_minor_units: string;
          sale_mode: string;
          updated_at: string;
        };
        Insert: {
          active?: boolean;
          business_id: string;
          created_at?: string;
          id?: string;
          name: string;
          price_minor_units: string;
          sale_mode: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          business_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          price_minor_units?: string;
          sale_mode?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      business_devices: {
        Row: {
          acknowledged_at: string | null;
          authorization_snapshot: Json;
          authorized_user_ids: string[];
          business_id: string;
          device_id: string;
          expires_at: string;
          id: string;
          lost_reason: string | null;
          name: string;
          prepared_at: string;
          prepared_by: string;
          revoked_at: string | null;
          status: string;
          synced_revision: number;
          turn_ends_at: string;
        };
        Insert: {
          acknowledged_at?: string | null;
          authorization_snapshot: Json;
          authorized_user_ids: string[];
          business_id: string;
          device_id: string;
          expires_at: string;
          id?: string;
          lost_reason?: string | null;
          name: string;
          prepared_at?: string;
          prepared_by: string;
          revoked_at?: string | null;
          status: string;
          synced_revision?: number;
          turn_ends_at: string;
        };
        Update: {
          acknowledged_at?: string | null;
          authorization_snapshot?: Json;
          authorized_user_ids?: string[];
          business_id?: string;
          device_id?: string;
          expires_at?: string;
          id?: string;
          lost_reason?: string | null;
          name?: string;
          prepared_at?: string;
          prepared_by?: string;
          revoked_at?: string | null;
          status?: string;
          synced_revision?: number;
          turn_ends_at?: string;
        };
        Relationships: [];
      };
      business_unverified_operations: {
        Row: {
          business_id: string;
          operation_id: string;
          device_id: string;
          actor_id: string;
          source: string;
          payload: Json;
          recorded_at: string;
          received_at: string;
          status: string;
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_reason: string | null;
        };
        Insert: {
          business_id: string;
          operation_id: string;
          device_id: string;
          actor_id: string;
          source: string;
          payload: Json;
          recorded_at: string;
          received_at?: string;
          status?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_reason?: string | null;
        };
        Update: {
          business_id?: string;
          operation_id?: string;
          device_id?: string;
          actor_id?: string;
          source?: string;
          payload?: Json;
          recorded_at?: string;
          received_at?: string;
          status?: string;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_reason?: string | null;
        };
        Relationships: [];
      };
      business_unverified_operation_history: {
        Row: {
          id: string;
          business_id: string;
          operation_id: string;
          source: string;
          decision: string;
          reason: string;
          reviewed_by: string;
          permission: string;
          reviewed_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          operation_id: string;
          source: string;
          decision: string;
          reason: string;
          reviewed_by: string;
          permission: string;
          reviewed_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          operation_id?: string;
          source?: string;
          decision?: string;
          reason?: string;
          reviewed_by?: string;
          permission?: string;
          reviewed_at?: string;
        };
        Relationships: [];
      };
      business_cash_registers: {
        Row: {
          business_id: string;
          closed_at: string | null;
          closed_by: string | null;
          closing_operation_id: string | null;
          expected_amount_minor_units: string | null;
          counted_amount_minor_units: string | null;
          difference_minor_units: string | null;
          review_status: string;
          unresolved_device_ids: string[];
          closure_review_reason: string | null;
          id: string;
          opened_at: string;
          opened_by: string;
          opening_amount_minor_units: string;
          opening_operation_id: string;
          participating_device_ids: string[];
          status: string;
        };
        Insert: {
          business_id: string;
          closed_at?: string | null;
          closed_by?: string | null;
          closing_operation_id?: string | null;
          expected_amount_minor_units?: string | null;
          counted_amount_minor_units?: string | null;
          difference_minor_units?: string | null;
          review_status?: string;
          unresolved_device_ids?: string[];
          closure_review_reason?: string | null;
          id?: string;
          opened_at?: string;
          opened_by: string;
          opening_amount_minor_units: string;
          opening_operation_id: string;
          participating_device_ids: string[];
          status?: string;
        };
        Update: {
          business_id?: string;
          closed_at?: string | null;
          closed_by?: string | null;
          closing_operation_id?: string | null;
          expected_amount_minor_units?: string | null;
          counted_amount_minor_units?: string | null;
          difference_minor_units?: string | null;
          review_status?: string;
          unresolved_device_ids?: string[];
          closure_review_reason?: string | null;
          id?: string;
          opened_at?: string;
          opened_by?: string;
          opening_amount_minor_units?: string;
          opening_operation_id?: string;
          participating_device_ids?: string[];
          status?: string;
        };
        Relationships: [];
      };
      business_accounts: {
        Row: {
          business_id: string;
          cancellation_operation_id: string | null;
          cancellation_reason: string | null;
          cash_entry_mode_at_open: "exact" | "received";
          payment_timing_at_open: "before_service" | "after_service";
          service_tracking_at_open: boolean;
          created_at: string;
          created_by: string;
          id: string;
          linked_from: string | null;
          table_id: string | null;
          name: string;
          opening_operation_id: string;
          paid_at: string | null;
          register_id: string;
          service_mode: string;
          service_status: string;
          status: string;
        };
        Insert: {
          business_id: string;
          cancellation_operation_id?: string | null;
          cancellation_reason?: string | null;
          cash_entry_mode_at_open: "exact" | "received";
          payment_timing_at_open?: "before_service" | "after_service";
          service_tracking_at_open?: boolean;
          created_at?: string;
          created_by: string;
          id?: string;
          linked_from?: string | null;
          table_id?: string | null;
          name: string;
          opening_operation_id: string;
          paid_at?: string | null;
          register_id: string;
          service_mode: string;
          service_status?: string;
          status?: string;
        };
        Update: {
          business_id?: string;
          cancellation_operation_id?: string | null;
          cancellation_reason?: string | null;
          cash_entry_mode_at_open?: "exact" | "received";
          payment_timing_at_open?: "before_service" | "after_service";
          service_tracking_at_open?: boolean;
          created_at?: string;
          created_by?: string;
          id?: string;
          linked_from?: string | null;
          table_id?: string | null;
          name?: string;
          opening_operation_id?: string;
          paid_at?: string | null;
          register_id: string;
          service_mode?: string;
          service_status?: string;
          status?: string;
        };
        Relationships: [];
      };
      business_account_items: {
        Row: {
          account_id: string;
          business_id: string;
          created_at: string;
          created_by: string;
          created_device_id: string | null;
          delivered_at: string | null;
          delivery_operation_id: string | null;
          id: string;
          line_total_minor_units: string;
          operation_id: string;
          transfer_operation_id: string | null;
          product_id: string;
          product_name: string;
          quantity: number | null;
          ready_quantity: number;
          delivered_quantity: number;
          sale_mode: string;
          service_status: string;
          unit_price_minor_units: string;
        };
        Insert: {
          account_id: string;
          business_id: string;
          created_at?: string;
          created_by: string;
          created_device_id?: string | null;
          delivered_at?: string | null;
          delivery_operation_id?: string | null;
          id?: string;
          line_total_minor_units: string;
          operation_id: string;
          transfer_operation_id?: string | null;
          product_id: string;
          product_name: string;
          quantity?: number | null;
          ready_quantity?: number;
          delivered_quantity?: number;
          sale_mode: string;
          service_status: string;
          unit_price_minor_units: string;
        };
        Update: {
          account_id?: string;
          business_id?: string;
          created_at?: string;
          created_by?: string;
          created_device_id?: string | null;
          delivered_at?: string | null;
          delivery_operation_id?: string | null;
          id?: string;
          line_total_minor_units?: string;
          operation_id?: string;
          transfer_operation_id?: string | null;
          product_id?: string;
          product_name?: string;
          quantity?: number | null;
          ready_quantity?: number;
          delivered_quantity?: number;
          sale_mode?: string;
          service_status?: string;
          unit_price_minor_units?: string;
        };
        Relationships: [];
      };
      business_tables: {
        Row: {
          removed_at: string | null;
          id: string;
          business_id: string;
          name: string;
          status: string;
          created_by: string;
          created_at: string;
          released_by: string | null;
          released_at: string | null;
          area: string | null;
          kind: string;
          grid_col: number | null;
          grid_row: number | null;
        };
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          status?: string;
          created_by: string;
          created_at?: string;
          released_by?: string | null;
          released_at?: string | null;
          area?: string | null;
          kind?: string;
          grid_col?: number | null;
          grid_row?: number | null;
        };
        Update: {
          id?: string;
          business_id?: string;
          name?: string;
          status?: string;
          created_by?: string;
          created_at?: string;
          released_by?: string | null;
          released_at?: string | null;
          area?: string | null;
          kind?: string;
          grid_col?: number | null;
          grid_row?: number | null;
        };
        Relationships: [];
      };
      business_account_item_transfers: {
        Row: {
          operation_id: string;
          business_id: string;
          source_account_id: string;
          destination_account_id: string;
          source_item_id: string;
          destination_item_id: string;
          quantity: number | null;
          amount_minor_units: string;
          created_by: string;
          created_at: string;
        };
        Insert: {
          operation_id: string;
          business_id: string;
          source_account_id: string;
          destination_account_id: string;
          source_item_id: string;
          destination_item_id: string;
          quantity?: number | null;
          amount_minor_units: string;
          created_by: string;
          created_at?: string;
        };
        Update: {
          operation_id?: string;
          business_id?: string;
          source_account_id?: string;
          destination_account_id?: string;
          source_item_id?: string;
          destination_item_id?: string;
          quantity?: number | null;
          amount_minor_units?: string;
          created_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      business_account_item_service_movements: {
        Row: {
          operation_id: string;
          business_id: string;
          item_id: string;
          movement: "prepared" | "delivered";
          quantity: number | null;
          created_by: string;
          device_id: string;
          recorded_at: string;
          created_at: string;
          time_zone_at_operation: string;
          day_start_at_operation: string;
          operational_day: string;
          time_reviewed_at: string | null;
        };
        Insert: {
          operation_id: string;
          business_id: string;
          item_id: string;
          movement: "prepared" | "delivered";
          quantity?: number | null;
          created_by: string;
          device_id: string;
          recorded_at: string;
          created_at?: string;
          time_zone_at_operation: string;
          day_start_at_operation: string;
          operational_day: string;
          time_reviewed_at?: string | null;
        };
        Update: {
          operation_id?: string;
          business_id?: string;
          item_id?: string;
          movement?: "prepared" | "delivered";
          quantity?: number | null;
          created_by?: string;
          device_id?: string;
          recorded_at?: string;
          created_at?: string;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
          time_reviewed_at?: string | null;
        };
        Relationships: [];
      };
      business_account_payments: {
        Row: {
          account_id: string;
          business_id: string;
          change_minor_units: string;
          created_at: string;
          created_by: string;
          device_id: string;
          recorded_at: string;
          time_reviewed_at: string | null;
          time_zone_at_operation: string;
          day_start_at_operation: string;
          operational_day: string;
          id: string;
          operation_id: string;
          received_minor_units: string;
          register_id: string;
          total_minor_units: string;
        };
        Insert: {
          account_id: string;
          business_id: string;
          change_minor_units: string;
          created_at?: string;
          created_by: string;
          device_id: string;
          recorded_at?: string;
          time_reviewed_at?: string | null;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
          id?: string;
          operation_id: string;
          received_minor_units: string;
          register_id: string;
          total_minor_units: string;
        };
        Update: {
          account_id?: string;
          business_id?: string;
          change_minor_units?: string;
          created_at?: string;
          created_by?: string;
          device_id?: string;
          recorded_at?: string;
          time_reviewed_at?: string | null;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
          id?: string;
          operation_id?: string;
          received_minor_units?: string;
          register_id?: string;
          total_minor_units?: string;
        };
        Relationships: [];
      };
      business_account_refunds: {
        Row: {
          id: string;
          business_id: string;
          payment_id: string;
          register_id: string;
          operation_id: string;
          requested_item_id: string | null;
          requested_quantity: number | null;
          amount_minor_units: string;
          reason: string;
          created_by: string;
          device_id: string;
          recorded_at: string;
          created_at: string;
          time_reviewed_at: string | null;
          time_zone_at_operation: string;
          day_start_at_operation: string;
          operational_day: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          payment_id: string;
          register_id: string;
          operation_id: string;
          requested_item_id?: string | null;
          requested_quantity?: number | null;
          amount_minor_units: string;
          reason: string;
          created_by: string;
          device_id: string;
          recorded_at: string;
          created_at?: string;
          time_reviewed_at?: string | null;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          payment_id?: string;
          register_id?: string;
          operation_id?: string;
          requested_item_id?: string | null;
          requested_quantity?: number | null;
          amount_minor_units?: string;
          reason?: string;
          created_by?: string;
          device_id?: string;
          recorded_at?: string;
          created_at?: string;
          time_reviewed_at?: string | null;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
        };
        Relationships: [];
      };
      business_payment_corrections: {
        Row: {
          id: string;
          business_id: string;
          payment_id: string;
          operation_id: string;
          received_minor_units: string;
          reason: string;
          created_by: string;
          device_id: string;
          recorded_at: string;
          created_at: string;
          time_reviewed_at: string | null;
          time_zone_at_operation: string;
          day_start_at_operation: string;
          operational_day: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          payment_id: string;
          operation_id: string;
          received_minor_units: string;
          reason: string;
          created_by: string;
          device_id: string;
          recorded_at: string;
          created_at?: string;
          time_reviewed_at?: string | null;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          payment_id?: string;
          operation_id?: string;
          received_minor_units?: string;
          reason?: string;
          created_by?: string;
          device_id?: string;
          recorded_at?: string;
          created_at?: string;
          time_reviewed_at?: string | null;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
        };
        Relationships: [];
      };
      business_account_refund_items: {
        Row: {
          refund_id: string;
          account_item_id: string;
          quantity: number | null;
          amount_minor_units: string;
        };
        Insert: {
          refund_id: string;
          account_item_id: string;
          quantity?: number | null;
          amount_minor_units: string;
        };
        Update: {
          refund_id?: string;
          account_item_id?: string;
          quantity?: number | null;
          amount_minor_units?: string;
        };
        Relationships: [];
      };
      business_account_item_cancellations: {
        Row: {
          id: string;
          business_id: string;
          item_id: string;
          refund_id: string;
          operation_id: string;
          reason: string;
          created_by: string;
          device_id: string;
          recorded_at: string;
          created_at: string;
          time_reviewed_at: string | null;
          time_zone_at_operation: string;
          day_start_at_operation: string;
          operational_day: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          item_id: string;
          refund_id: string;
          operation_id: string;
          reason: string;
          created_by: string;
          device_id: string;
          recorded_at: string;
          created_at?: string;
          time_reviewed_at?: string | null;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          item_id?: string;
          refund_id?: string;
          operation_id?: string;
          reason?: string;
          created_by?: string;
          device_id?: string;
          recorded_at?: string;
          created_at?: string;
          time_reviewed_at?: string | null;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
        };
        Relationships: [];
      };
      business_cash_participants: {
        Row: {
          register_id: string;
          device_id: string;
          finished_at: string | null;
          finished_by: string | null;
        };
        Insert: {
          register_id: string;
          device_id: string;
          finished_at?: string | null;
          finished_by?: string | null;
        };
        Update: {
          register_id?: string;
          device_id?: string;
          finished_at?: string | null;
          finished_by?: string | null;
        };
        Relationships: [];
      };
      business_cash_movements: {
        Row: {
          id: string;
          business_id: string;
          register_id: string;
          operation_id: string;
          direction: string;
          amount_minor_units: string;
          reason: string;
          created_by: string;
          device_id: string;
          permission: string;
          recorded_at: string;
          created_at: string;
          time_reviewed_at: string | null;
          time_zone_at_operation: string;
          day_start_at_operation: string;
          operational_day: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          register_id: string;
          operation_id: string;
          direction: string;
          amount_minor_units: string;
          reason: string;
          created_by: string;
          device_id: string;
          permission?: string;
          recorded_at: string;
          created_at?: string;
          time_reviewed_at?: string | null;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          register_id?: string;
          operation_id?: string;
          direction?: string;
          amount_minor_units?: string;
          reason?: string;
          created_by?: string;
          device_id?: string;
          permission?: string;
          recorded_at?: string;
          created_at?: string;
          time_reviewed_at?: string | null;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
        };
        Relationships: [];
      };
      business_expenses: {
        Row: {
          operation_id: string;
          business_id: string;
          amount_minor_units: string;
          description: string;
          receipt_path: string | null;
          cash_register_id: string | null;
          cash_operation_id: string | null;
          created_by: string;
          device_id: string;
          recorded_at: string;
          time_zone_at_operation: string;
          day_start_at_operation: string;
          operational_day: string;
          created_at: string;
        };
        Insert: {
          operation_id: string;
          business_id: string;
          amount_minor_units: string;
          description: string;
          receipt_path?: string | null;
          cash_register_id?: string | null;
          cash_operation_id?: string | null;
          created_by: string;
          device_id: string;
          recorded_at: string;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
          created_at?: string;
        };
        Update: {
          operation_id?: string;
          business_id?: string;
          amount_minor_units?: string;
          description?: string;
          receipt_path?: string | null;
          cash_register_id?: string | null;
          cash_operation_id?: string | null;
          created_by?: string;
          device_id?: string;
          recorded_at?: string;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      business_inventory_items: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          item_kind: string;
          base_unit: string;
          product_id: string | null;
          quantity_on_hand: number;
          active: boolean;
          created_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          item_kind: string;
          base_unit: string;
          product_id?: string | null;
          quantity_on_hand?: number;
          active?: boolean;
          created_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          name?: string;
          item_kind?: string;
          base_unit?: string;
          product_id?: string | null;
          quantity_on_hand?: number;
          active?: boolean;
          created_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      business_inventory_movements: {
        Row: {
          operation_id: string;
          business_id: string;
          item_id: string;
          movement_kind: string;
          entered_quantity: number | null;
          entered_unit: string | null;
          package_count: number | null;
          package_content: number | null;
          package_unit: string | null;
          quantity_base: number | null;
          purchase_amount_minor_units: string | null;
          created_by: string;
          device_id: string;
          recorded_at: string;
          time_zone_at_operation: string;
          day_start_at_operation: string;
          operational_day: string;
          created_at: string;
        };
        Insert: {
          operation_id: string;
          business_id: string;
          item_id: string;
          movement_kind: string;
          entered_quantity?: number | null;
          entered_unit?: string | null;
          package_count?: number | null;
          package_content?: number | null;
          package_unit?: string | null;
          quantity_base?: number | null;
          purchase_amount_minor_units?: string | null;
          created_by: string;
          device_id: string;
          recorded_at: string;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
          created_at?: string;
        };
        Update: {
          operation_id?: string;
          business_id?: string;
          item_id?: string;
          movement_kind?: string;
          entered_quantity?: number | null;
          entered_unit?: string | null;
          package_count?: number | null;
          package_content?: number | null;
          package_unit?: string | null;
          quantity_base?: number | null;
          purchase_amount_minor_units?: string | null;
          created_by?: string;
          device_id?: string;
          recorded_at?: string;
          time_zone_at_operation?: string;
          day_start_at_operation?: string;
          operational_day?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      business_inventory_presentations: {
        Row: {
          id: string;
          business_id: string;
          item_id: string;
          name: string;
          package_content: number;
          package_unit: string;
          created_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          item_id: string;
          name: string;
          package_content: number;
          package_unit: string;
          created_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          item_id?: string;
          name?: string;
          package_content?: number;
          package_unit?: string;
          created_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      business_expense_inventory_links: {
        Row: {
          business_id: string;
          expense_operation_id: string;
          inventory_operation_id: string;
          linked_by: string;
          linked_at: string;
        };
        Insert: {
          business_id: string;
          expense_operation_id: string;
          inventory_operation_id: string;
          linked_by: string;
          linked_at?: string;
        };
        Update: {
          business_id?: string;
          expense_operation_id?: string;
          inventory_operation_id?: string;
          linked_by?: string;
          linked_at?: string;
        };
        Relationships: [];
      };
      business_notes: {
        Row: {
          id: string;
          operation_id: string;
          business_id: string;
          title: string;
          body: string;
          created_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          operation_id: string;
          business_id: string;
          title: string;
          body: string;
          created_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          operation_id?: string;
          business_id?: string;
          title?: string;
          body?: string;
          created_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      business_recipes: {
        Row: {
          id: string;
          version: number;
          operation_id: string;
          business_id: string;
          name: string;
          description: string;
          yield_quantity: number | null;
          yield_unit: string | null;
          current: boolean;
          created_by: string;
          created_at: string;
        };
        Insert: {
          id: string;
          version: number;
          operation_id: string;
          business_id: string;
          name: string;
          description?: string;
          yield_quantity?: number | null;
          yield_unit?: string | null;
          current?: boolean;
          created_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          version?: number;
          operation_id?: string;
          business_id?: string;
          name?: string;
          description?: string;
          yield_quantity?: number | null;
          yield_unit?: string | null;
          current?: boolean;
          created_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      business_recipe_ingredients: {
        Row: {
          recipe_id: string;
          recipe_version: number;
          position: number;
          ingredient_name: string;
          quantity: number;
          unit: string;
          inventory_item_id: string | null;
        };
        Insert: {
          recipe_id: string;
          recipe_version: number;
          position: number;
          ingredient_name: string;
          quantity: number;
          unit: string;
          inventory_item_id?: string | null;
        };
        Update: {
          recipe_id?: string;
          recipe_version?: number;
          position?: number;
          ingredient_name?: string;
          quantity?: number;
          unit?: string;
          inventory_item_id?: string | null;
        };
        Relationships: [];
      };
      business_operation_time_review_history: {
        Row: {
          id: string;
          business_id: string;
          source: string;
          operation_id: string;
          previous_recorded_at: string;
          corrected_recorded_at: string | null;
          decision: string;
          reason: string;
          permission: string;
          reviewed_by: string;
          reviewed_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          source: string;
          operation_id: string;
          previous_recorded_at: string;
          corrected_recorded_at?: string | null;
          decision: string;
          reason: string;
          permission?: string;
          reviewed_by: string;
          reviewed_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          source?: string;
          operation_id?: string;
          previous_recorded_at?: string;
          corrected_recorded_at?: string | null;
          decision?: string;
          reason?: string;
          permission?: string;
          reviewed_by?: string;
          reviewed_at?: string;
        };
        Relationships: [];
      };
      business_refund_reviews: {
        Row: {
          payment_id: string;
          business_id: string;
          outcome: string;
          duplicate_refund_id: string | null;
          reason: string;
          reviewed_by: string;
          reviewed_at: string;
        };
        Insert: {
          payment_id: string;
          business_id: string;
          outcome: string;
          duplicate_refund_id?: string | null;
          reason: string;
          reviewed_by: string;
          reviewed_at?: string;
        };
        Update: {
          payment_id?: string;
          business_id?: string;
          outcome?: string;
          duplicate_refund_id?: string | null;
          reason?: string;
          reviewed_by?: string;
          reviewed_at?: string;
        };
        Relationships: [];
      };
      business_refund_review_history: {
        Row: {
          id: string;
          payment_id: string;
          business_id: string;
          outcome: string;
          duplicate_refund_id: string | null;
          reason: string;
          reviewed_by: string;
          permission: string;
          reviewed_at: string;
        };
        Insert: {
          id?: string;
          payment_id: string;
          business_id: string;
          outcome: string;
          duplicate_refund_id?: string | null;
          reason: string;
          reviewed_by: string;
          permission?: string;
          reviewed_at?: string;
        };
        Update: {
          id?: string;
          payment_id?: string;
          business_id?: string;
          outcome?: string;
          duplicate_refund_id?: string | null;
          reason?: string;
          reviewed_by?: string;
          permission?: string;
          reviewed_at?: string;
        };
        Relationships: [];
      };
      business_cash_review_history: {
        Row: {
          id: string;
          business_id: string;
          register_id: string;
          outcome: string;
          reason: string;
          reviewed_by: string;
          permission: string;
          reviewed_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          register_id: string;
          outcome: string;
          reason: string;
          reviewed_by: string;
          permission?: string;
          reviewed_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          register_id?: string;
          outcome?: string;
          reason?: string;
          reviewed_by?: string;
          permission?: string;
          reviewed_at?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      create_test_business: { Args: { p_name: string }; Returns: string };
      create_test_operation: {
        Args: { p_body: Json; p_business_id: string; p_operation_id: string };
        Returns: Database["public"]["Tables"]["test_operations"]["Row"];
        SetofOptions: {
          from: "*";
          to: "test_operations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      update_business_setup: {
        Args: {
          p_accent: string;
          p_business_id: string;
          p_currency: string;
          p_day_start: string;
          p_enabled_modules: string[];
          p_locale: string;
          p_name: string;
          p_time_zone: string;
        };
        Returns: undefined;
      };
      update_business_configuration: {
        Args: {
          p_business_id: string;
          p_name: string;
          p_accent: string;
          p_currency: string;
          p_locale: string;
          p_time_zone: string;
          p_day_start: string;
          p_enabled_modules: string[];
          p_margin_hours: number;
          p_hard_limit_hours: number;
          p_cash_mode: string;
          p_counter_timing: string;
          p_takeout_timing: string;
          p_refund_mode: string;
          p_counter_service_tracking: boolean;
          p_takeout_service_tracking: boolean;
        };
        Returns: undefined;
      };
      add_business_member_by_email: {
        Args: { p_business_id: string; p_email: string };
        Returns: string;
      };
      list_business_members: {
        Args: { p_business_id: string };
        Returns: { email: string; name: string | null; permissions: Json; user_id: string }[];
      };
      create_business_invitation: {
        Args: { p_business_id: string; p_name: string; p_email: string; p_permissions: Json };
        Returns: undefined;
      };
      list_business_invitations: {
        Args: { p_business_id: string };
        Returns: { id: string; name: string; email: string }[];
      };
      cancel_business_invitation: {
        Args: { p_business_id: string; p_invitation_id: string };
        Returns: undefined;
      };
      enter_business: {
        Args: { p_device_id: string; p_device_name: string; p_name?: string };
        Returns: Json;
      };
      set_business_member_permissions: {
        Args: { p_business_id: string; p_permissions: Json; p_user_id: string };
        Returns: undefined;
      };
      save_business_product: {
        Args: {
          p_active: boolean;
          p_business_id: string;
          p_name: string;
          p_price_minor_units: string;
          p_product_id: string | null;
          p_sale_mode: string;
        };
        Returns: string;
      };
      member_has_permission: {
        Args: { p_business_id: string; p_permission: string };
        Returns: boolean;
      };
      prepare_business_device: {
        Args: {
          p_business_id: string;
          p_device_id: string;
          p_name: string;
          p_turn_ends_at: string;
          p_user_ids: string[];
        };
        Returns: Database["public"]["Tables"]["business_devices"]["Row"];
      };
      list_business_devices: {
        Args: { p_business_id: string };
        Returns: Database["public"]["Tables"]["business_devices"]["Row"][];
      };
      revoke_business_device: {
        Args: { p_business_id: string; p_device_id: string; p_lost: boolean; p_reason: string };
        Returns: undefined;
      };
      get_business_device_authorization: {
        Args: { p_business_id: string; p_device_id: string };
        Returns: {
          acknowledged_at: string | null;
          expires_at: string;
          revoked_at: string | null;
          status: string;
        }[];
      };
      acknowledge_business_device_revocation: {
        Args: { p_business_id: string; p_device_id: string };
        Returns: undefined;
      };
      acknowledge_business_device_sync: {
        Args: { p_business_id: string; p_device_id: string; p_revision: number; p_snapshot: Json };
        Returns: undefined;
      };
      get_business_device_snapshot: {
        Args: { p_business_id: string; p_device_id: string };
        Returns: Json;
      };
      open_business_cash: {
        Args: {
          p_actor_id: string;
          p_business_id: string;
          p_device_id: string;
          p_opening_amount: string;
          p_operation_id: string;
          p_participating_device_ids: string[];
        };
        Returns: Database["public"]["Tables"]["business_cash_registers"]["Row"];
      };
      get_open_business_cash: {
        Args: { p_business_id: string };
        Returns: Database["public"]["Tables"]["business_cash_registers"]["Row"][];
      };
      get_business_cash_summary: {
        Args: { p_business_id: string; p_device_id: string; p_actor_id: string };
        Returns: Json;
      };
      finish_business_cash_participation: {
        Args: { p_register_id: string; p_device_id: string; p_actor_id: string };
        Returns: Database["public"]["Tables"]["business_cash_participants"]["Row"];
      };
      create_business_cash_movement: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_register_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_direction: string;
          p_amount: string;
          p_reason: string;
          p_recorded_at?: string;
        };
        Returns: Database["public"]["Tables"]["business_cash_movements"]["Row"];
      };
      create_business_expense: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_amount: string;
          p_description: string;
          p_receipt_path: string | null;
          p_recorded_at: string;
          p_register_id: string | null;
          p_cash_operation_id: string | null;
        };
        Returns: Database["public"]["Tables"]["business_expenses"]["Row"];
      };
      list_business_expenses: {
        Args: { p_business_id: string };
        Returns: Database["public"]["Tables"]["business_expenses"]["Row"][];
      };
      create_business_inventory_item: {
        Args: {
          p_business_id: string;
          p_name: string;
          p_item_kind: string;
          p_base_unit: string;
          p_product_id?: string | null;
        };
        Returns: Database["public"]["Tables"]["business_inventory_items"]["Row"];
      };
      set_business_inventory_device_allocations: {
        Args: { p_business_id: string; p_item_id: string; p_allocations: Json };
        Returns: undefined;
      };
      allocate_business_inventory_equally: {
        Args: { p_business_id: string; p_item_id: string };
        Returns: undefined;
      };
      list_business_inventory_device_allocations: {
        Args: { p_business_id: string };
        Returns: {
          item_id: string;
          item_name: string;
          product_id: string | null;
          device_id: string;
          device_name: string;
          assigned_quantity: number;
          used_quantity: number;
          reserved_quantity: number;
          available_quantity: number;
        }[];
      };
      record_business_inventory_reactivation_count: {
        Args: { p_business_id: string; p_item_id: string; p_quantity: number };
        Returns: undefined;
      };
      list_business_inventory_adjustments: {
        Args: { p_business_id: string };
        Returns: {
          operation_id: string;
          item_id: string;
          item_name: string;
          device_id: string;
          kind: string;
          quantity: number;
          reason: string;
          returned_item_id: string | null;
          created_at: string;
        }[];
      };
      list_business_inventory_returnable_items: {
        Args: { p_business_id: string };
        Returns: {
          item_id: string;
          item_name: string;
          product_id: string;
          delivered_quantity: number;
          returned_quantity: number;
        }[];
      };
      record_business_inventory_adjustment: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_item_id: string;
          p_kind: string;
          p_quantity: number;
          p_reason: string;
          p_returned_item_id?: string | null;
        };
        Returns: {
          operation_id: string;
          business_id: string;
          item_id: string;
          device_id: string;
          kind: string;
          quantity: number;
          reason: string;
          returned_item_id: string | null;
          created_by: string;
          created_at: string;
        };
      };
      list_business_recipes_for_inventory: {
        Args: { p_business_id: string };
        Returns: {
          id: string;
          version: number;
          name: string;
          yield_quantity: number | null;
          yield_unit: string | null;
          ingredients: Json;
        }[];
      };
      save_business_product_recipe_link: {
        Args: { p_business_id: string; p_product_id: string; p_recipe_id: string | null };
        Returns: undefined;
      };
      list_business_product_recipe_links: {
        Args: { p_business_id: string };
        Returns: {
          product_id: string;
          recipe_id: string;
          recipe_name: string;
          recipe_version: number;
        }[];
      };
      list_business_inventory_sales_capacity: {
        Args: { p_business_id: string; p_device_id: string; p_actor_id: string };
        Returns: {
          product_id: string;
          available_quantity: number;
          reserved_quantity: number;
          quantity_on_hand: number;
          recipe_id: string | null;
          recipe_version: number | null;
        }[];
      };
      record_business_inventory_entry: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_item_id: string;
          p_movement_kind: string;
          p_quantity: number | null;
          p_unit: string | null;
          p_package_count: number | null;
          p_package_content: number | null;
          p_package_unit: string | null;
          p_amount: string | null;
          p_recorded_at: string;
        };
        Returns: Database["public"]["Tables"]["business_inventory_movements"]["Row"];
      };
      list_business_inventory_items: {
        Args: { p_business_id: string };
        Returns: Database["public"]["Tables"]["business_inventory_items"]["Row"][];
      };
      save_business_inventory_presentation: {
        Args: {
          p_business_id: string;
          p_item_id: string;
          p_name: string;
          p_package_content: number;
          p_package_unit: string;
        };
        Returns: Database["public"]["Tables"]["business_inventory_presentations"]["Row"];
      };
      list_business_inventory_presentations: {
        Args: { p_business_id: string; p_item_id: string };
        Returns: Database["public"]["Tables"]["business_inventory_presentations"]["Row"][];
      };
      link_business_expense_inventory: {
        Args: {
          p_business_id: string;
          p_expense_operation_id: string;
          p_inventory_operation_id: string;
        };
        Returns: Database["public"]["Tables"]["business_expense_inventory_links"]["Row"];
      };
      list_business_expense_inventory_links: {
        Args: { p_business_id: string };
        Returns: {
          expense_operation_id: string;
          expense_description: string;
          amount_minor_units: string;
          inventory_operation_id: string;
          item_name: string;
          quantity_base: number | null;
          linked_at: string;
        }[];
      };
      list_business_inventory_movements: {
        Args: { p_business_id: string };
        Returns: {
          operation_id: string;
          item_id: string;
          item_name: string;
          movement_kind: string;
          quantity_base: number | null;
          purchase_amount_minor_units: string | null;
          operational_day: string;
          created_at: string;
        }[];
      };
      create_business_note: {
        Args: { p_operation_id: string; p_business_id: string; p_title: string; p_body: string };
        Returns: Database["public"]["Tables"]["business_notes"]["Row"];
      };
      save_business_recipe: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_recipe_id: string | null;
          p_name: string;
          p_description: string;
          p_yield_quantity: number | null;
          p_yield_unit: string | null;
          p_ingredients: Json;
        };
        Returns: Database["public"]["Tables"]["business_recipes"]["Row"];
      };
      list_business_notes: {
        Args: { p_business_id: string };
        Returns: Database["public"]["Tables"]["business_notes"]["Row"][];
      };
      list_business_recipes: {
        Args: { p_business_id: string };
        Returns: {
          id: string;
          version: number;
          name: string;
          description: string;
          yield_quantity: number | null;
          yield_unit: string | null;
          ingredients: Json;
          created_at: string;
        }[];
      };
      list_business_recipe_cost_inputs: {
        Args: { p_business_id: string };
        Returns: {
          item_id: string;
          item_name: string;
          base_unit: string;
          purchase_amount_minor_units: string;
          quantity_base: string;
          created_at: string;
        }[];
      };
      list_business_device_sync_status: {
        Args: { p_business_id: string };
        Returns: {
          device_id: string;
          name: string;
          status: string;
          synced_revision: number;
          required_revision: number;
        }[];
      };
      list_business_time_review_queue: {
        Args: { p_business_id: string };
        Returns: {
          source: string;
          operation_id: string;
          recorded_at: string;
          received_at: string;
          operational_day: string;
          actor: string;
          device_id: string;
        }[];
      };
      review_business_operation_time: {
        Args: {
          p_business_id: string;
          p_source: string;
          p_operation_id: string;
          p_decision: string;
          p_corrected_at: string | null;
          p_reason: string;
        };
        Returns: undefined;
      };
      list_business_operation_time_review_history: {
        Args: { p_business_id: string };
        Returns: {
          source: string;
          operation_id: string;
          previous_recorded_at: string;
          corrected_recorded_at: string | null;
          decision: string;
          reason: string;
          permission: string;
          reviewed_by: string;
          reviewed_at: string;
        }[];
      };
      list_business_refund_review_queue: {
        Args: { p_business_id: string };
        Returns: {
          payment_id: string;
          account_name: string;
          refunds: Json;
          outcome: string | null;
          reason: string | null;
        }[];
      };
      review_business_refund_conflict: {
        Args: {
          p_business_id: string;
          p_payment_id: string;
          p_outcome: string;
          p_duplicate_operation_id: string | null;
          p_reason: string;
        };
        Returns: undefined;
      };
      record_business_account_payment_conflict: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_account_id: string;
          p_received: string;
        };
        Returns: {
          operation_id: string;
          business_id: string;
          account_id: string;
          payment_id: string;
          device_id: string;
          actor_id: string;
          received_minor_units: string;
          status: string;
          outcome: string | null;
          reason: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
        };
      };
      list_business_account_payment_conflicts: {
        Args: { p_business_id: string };
        Returns: {
          operation_id: string;
          account_id: string;
          account_name: string;
          table_id: string | null;
          payment_id: string;
          account_total_minor_units: string;
          received_minor_units: string;
          device_id: string;
          actor: string;
          created_at: string;
          status: string;
          outcome: string | null;
          reason: string | null;
        }[];
      };
      review_business_account_payment_conflict: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_outcome: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      list_business_refund_review_history: {
        Args: { p_business_id: string };
        Returns: {
          payment_id: string;
          outcome: string;
          duplicate_refund_id: string | null;
          reason: string;
          reviewed_by: string;
          permission: string;
          reviewed_at: string;
        }[];
      };
      get_business_device_authorization_id: {
        Args: { p_business_id: string; p_device_id: string };
        Returns: string;
      };
      submit_business_operation_for_review: {
        Args: {
          p_business_id: string;
          p_operation_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_source: string;
          p_payload: Json;
          p_recorded_at: string;
          p_authorization_id?: string | null;
        };
        Returns: {
          review_required: boolean;
          status: string | null;
          approved_payload: Json | null;
        }[];
      };
      list_business_unverified_operations: {
        Args: { p_business_id: string };
        Returns: {
          operation_id: string;
          device_id: string;
          device_name: string | null;
          actor: string;
          source: string;
          payload: Json;
          recorded_at: string;
          received_at: string;
          status: string;
          review_reason: string | null;
        }[];
      };
      review_business_unverified_operation: {
        Args: {
          p_business_id: string;
          p_operation_id: string;
          p_decision: string;
          p_corrected_payload: Json | null;
          p_reason: string;
        };
        Returns: undefined;
      };
      list_business_unverified_operation_history: {
        Args: { p_business_id: string };
        Returns: {
          operation_id: string;
          source: string;
          decision: string;
          reason: string;
          reviewed_by: string;
          permission: string;
          reviewed_at: string;
        }[];
      };
      complete_business_unverified_operation: {
        Args: { p_business_id: string; p_operation_id: string; p_reason: string };
        Returns: undefined;
      };
      create_business_table: {
        Args: { p_business_id: string; p_name: string };
        Returns: Database["public"]["Tables"]["business_tables"]["Row"];
      };
      set_business_product_category: {
        Args: { p_business_id: string; p_product_id: string; p_category: string };
        Returns: undefined;
      };
      create_business_scheduled_order: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_customer_name: string;
          p_customer_phone: string;
          p_due_date: string;
          p_due_time: string;
          p_items: Json;
          p_advance: string;
          p_cash_operation_id: string;
          p_note: string;
          p_method?: string;
        };
        Returns: Database["public"]["Tables"]["business_scheduled_orders"]["Row"];
      };
      deliver_business_scheduled_order: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_order_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_cash_operation_id: string;
          p_method?: string;
        };
        Returns: Database["public"]["Tables"]["business_scheduled_orders"]["Row"];
      };
      list_business_scheduled_orders: {
        Args: { p_business_id: string };
        Returns: Database["public"]["Tables"]["business_scheduled_orders"]["Row"][];
      };
      get_business_payment_settings: {
        Args: { p_business_id: string };
        Returns: Json;
      };
      set_business_payment_settings: {
        Args: { p_business_id: string; p_methods: string[]; p_nequi: string; p_breb: string };
        Returns: undefined;
      };
      pay_business_account_by_method: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_account_id: string;
          p_method: string;
          p_reference: string;
          p_recorded_at?: string;
        };
        Returns: Database["public"]["Tables"]["business_account_payments"]["Row"];
      };
      save_business_floor: {
        Args: {
          p_business_id: string;
          p_areas: Json;
          p_tables: Json;
          p_removed: string[];
        };
        Returns: undefined;
      };
      list_business_direct_sales: {
        Args: { p_business_id: string };
        Returns: {
          id: string;
          paid_at: string;
          summary: string;
          method: string;
          total_minor_units: string;
        }[];
      };
      list_business_tables: {
        Args: { p_business_id: string };
        Returns: Database["public"]["Tables"]["business_tables"]["Row"][];
      };
      set_business_table_layout: {
        Args: {
          p_business_id: string;
          p_table_id: string;
          p_kind: string;
          p_area?: string | null;
          p_col?: number | null;
          p_row?: number | null;
        };
        Returns: Database["public"]["Tables"]["business_tables"]["Row"];
      };
      rename_business_account: {
        Args: {
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_account_id: string;
          p_name: string;
        };
        Returns: Database["public"]["Tables"]["business_accounts"]["Row"];
      };
      release_business_table: {
        Args: { p_business_id: string; p_table_id: string };
        Returns: Database["public"]["Tables"]["business_tables"]["Row"];
      };
      move_business_account_item: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_source_item_id: string;
          p_destination_account_id: string;
          p_quantity?: number | null;
        };
        Returns: Database["public"]["Tables"]["business_account_item_transfers"]["Row"];
      };
      list_business_account_item_transfers: {
        Args: { p_business_id: string };
        Returns: {
          operation_id: string;
          source_account_id: string;
          source_account_name: string;
          destination_account_id: string;
          destination_account_name: string;
          source_item_id: string;
          destination_item_id: string;
          quantity: number | null;
          amount_minor_units: string;
          created_by: string;
          created_at: string;
        }[];
      };
      close_business_cash: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_counted_amount: string;
          p_lost_device_reason?: string | null;
        };
        Returns: Database["public"]["Tables"]["business_cash_registers"]["Row"];
      };
      list_business_pending_cash_reviews: {
        Args: { p_business_id: string };
        Returns: {
          register_id: string;
          closed_at: string;
          expected_amount_minor_units: string;
          counted_amount_minor_units: string;
          difference_minor_units: string;
          unresolved_device_ids: string[];
          reason: string;
        }[];
      };
      resolve_business_cash_review: {
        Args: { p_business_id: string; p_register_id: string; p_outcome: string; p_reason: string };
        Returns: undefined;
      };
      list_business_cash_review_history: {
        Args: { p_business_id: string };
        Returns: {
          register_id: string;
          outcome: string;
          reason: string;
          reviewed_by: string;
          permission: string;
          reviewed_at: string;
        }[];
      };
      list_cash_participant_devices: {
        Args: { p_business_id: string };
        Returns: { device_id: string; expires_at: string; name: string }[];
      };
      update_business_cash_entry_mode: {
        Args: { p_business_id: string; p_mode: "exact" | "received" };
        Returns: undefined;
      };
      update_business_payment_timing: {
        Args: {
          p_business_id: string;
          p_service_mode: string;
          p_timing: "before_service" | "after_service";
        };
        Returns: undefined;
      };
      update_business_refund_mode: {
        Args: { p_business_id: string; p_mode: "disabled" | "total_only" | "total_and_items" };
        Returns: undefined;
      };
      update_business_sales_rules: {
        Args: {
          p_business_id: string;
          p_cash_mode: "exact" | "received";
          p_counter_timing: "before_service" | "after_service";
          p_takeout_timing: "before_service" | "after_service";
          p_refund_mode: "disabled" | "total_only" | "total_and_items";
        };
        Returns: undefined;
      };
      create_business_refund: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_payment_id: string;
          p_item_id: string | null;
          p_quantity: number | null;
          p_reason: string;
          p_recorded_at?: string;
        };
        Returns: Database["public"]["Tables"]["business_account_refunds"]["Row"];
      };
      correct_business_payment: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_payment_id: string;
          p_received: string;
          p_reason: string;
          p_recorded_at?: string;
        };
        Returns: Database["public"]["Tables"]["business_payment_corrections"]["Row"];
      };
      cancel_paid_business_item: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_item_id: string;
          p_reason: string;
          p_recorded_at?: string;
        };
        Returns: Database["public"]["Tables"]["business_account_item_cancellations"]["Row"];
      };
      create_business_account: {
        Args: {
          p_actor_id: string;
          p_business_id: string;
          p_device_id: string;
          p_linked_from?: string | null;
          p_table_id?: string | null;
          p_name: string;
          p_operation_id: string;
          p_service_mode: string;
        };
        Returns: Database["public"]["Tables"]["business_accounts"]["Row"];
      };
      add_business_account_item: {
        Args: {
          p_account_id: string;
          p_actor_id: string;
          p_amount: string | null;
          p_business_id: string;
          p_delivered?: boolean;
          p_device_id: string;
          p_operation_id: string;
          p_product_id: string;
          p_quantity: number | null;
          p_recipe_id?: string | null;
          p_recipe_version?: number | null;
          p_recipe_snapshot_known?: boolean;
        };
        Returns: Database["public"]["Tables"]["business_account_items"]["Row"];
      };
      pay_business_account: {
        Args: {
          p_account_id: string;
          p_actor_id: string;
          p_business_id: string;
          p_device_id: string;
          p_operation_id: string;
          p_received: string;
          p_recorded_at?: string;
        };
        Returns: Database["public"]["Tables"]["business_account_payments"]["Row"];
      };
      cancel_empty_business_account: {
        Args: {
          p_account_id: string;
          p_actor_id: string;
          p_business_id: string;
          p_device_id: string;
          p_operation_id: string;
          p_reason: string;
        };
        Returns: Database["public"]["Tables"]["business_accounts"]["Row"];
      };
      list_business_accounts: {
        Args: { p_business_id: string };
        Returns: Database["public"]["Tables"]["business_accounts"]["Row"][];
      };
      list_business_account_items: {
        Args: { p_account_id: string };
        Returns: Database["public"]["Tables"]["business_account_items"]["Row"][];
      };
      mark_business_item_prepared: {
        Args: {
          p_actor_id: string;
          p_business_id: string;
          p_device_id: string;
          p_item_id: string;
          p_operation_id: string;
          p_quantity?: number | null;
          p_recorded_at?: string;
        };
        Returns: Database["public"]["Tables"]["business_account_items"]["Row"];
      };
      mark_business_item_delivered: {
        Args: {
          p_actor_id: string;
          p_business_id: string;
          p_device_id: string;
          p_item_id: string;
          p_operation_id: string;
          p_quantity?: number | null;
          p_recorded_at?: string;
        };
        Returns: Database["public"]["Tables"]["business_account_items"]["Row"];
      };
      record_business_item_service_movement: {
        Args: {
          p_operation_id: string;
          p_business_id: string;
          p_device_id: string;
          p_actor_id: string;
          p_item_id: string;
          p_movement: string;
          p_quantity: number;
          p_recorded_at: string;
        };
        Returns: Database["public"]["Tables"]["business_account_items"]["Row"];
      };
      list_business_paid_accounts: {
        Args: { p_business_id: string };
        Returns: { id: string; name: string; paid_at: string; table_id: string | null }[];
      };
      get_business_receipt: { Args: { p_account_id: string }; Returns: Json };
      update_offline_authorization_limits: {
        Args: { p_business_id: string; p_hard_limit_hours: number; p_margin_hours: number };
        Returns: undefined;
      };
      get_business_manual_chat_settings: {
        Args: { p_business_id: string };
        Returns: {
          enabled: boolean;
          model: string;
          evaluation_version: string;
          configuration_hash: string;
          exact_proposal_rate: number;
          clarification_rate: number;
          invariant_violations: number;
          daily_limit_usd: number;
          input_usd_per_million: number;
          output_usd_per_million: number;
          evaluated_at: string;
          daily_cost_usd: number;
        }[];
      };
      save_business_manual_chat_evaluation: {
        Args: {
          p_business_id: string;
          p_model: string;
          p_evaluation_version: string;
          p_configuration_hash: string;
          p_exact_proposal_rate: number;
          p_clarification_rate: number;
          p_invariant_violations: number;
          p_daily_limit_usd: number;
          p_input_usd_per_million: number;
          p_output_usd_per_million: number;
        };
        Returns: undefined;
      };
      set_business_manual_chat_enabled: {
        Args: {
          p_business_id: string;
          p_enabled: boolean;
          p_evaluation_version: string;
          p_configuration_hash: string;
        };
        Returns: undefined;
      };
      record_business_manual_chat_usage: {
        Args: {
          p_business_id: string;
          p_model: string;
          p_evaluation_version: string;
          p_configuration_hash: string;
          p_input_tokens: number;
          p_output_tokens: number;
        };
        Returns: number;
      };
      record_business_manual_chat_evaluation_usage: {
        Args: {
          p_business_id: string;
          p_model: string;
          p_configuration_hash: string;
          p_daily_limit_usd: number;
          p_input_usd_per_million: number;
          p_output_usd_per_million: number;
          p_input_tokens: number;
          p_output_tokens: number;
        };
        Returns: boolean;
      };
      report_business_manual_chat_incident: {
        Args: { p_business_id: string; p_reason: string };
        Returns: undefined;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
