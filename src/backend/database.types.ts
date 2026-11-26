// Public schema from Supabase CLI 3.4.0; unused generated helper exports omitted.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      business_members: {
        Row: { business_id: string; can_write: boolean; user_id: string; permissions: Json }
        Insert: { business_id: string; can_write?: boolean; user_id: string; permissions?: Json }
        Update: { business_id?: string; can_write?: boolean; user_id?: string; permissions?: Json }
        Relationships: [{
          foreignKeyName: 'business_members_business_id_fkey'
          columns: ['business_id']
          isOneToOne: false
          referencedRelation: 'test_businesses'
          referencedColumns: ['id']
        }]
      }
      test_businesses: {
        Row: { accent: string; cash_entry_mode: 'exact' | 'received'; configuration_revision: number; counter_payment_timing: 'before_service' | 'after_service'; takeout_payment_timing: 'before_service' | 'after_service'; refund_mode:'disabled'|'total_only'|'total_and_items'; created_by: string; currency: string; enabled_modules: string[]; first_amount_at: string | null; id: string; locale: string; name: string; offline_hard_limit_hours: number; offline_margin_hours: number; operational_day_start: string; time_zone: string }
        Insert: { accent?: string; cash_entry_mode?: 'exact' | 'received'; configuration_revision?: number; counter_payment_timing?: 'before_service' | 'after_service'; takeout_payment_timing?: 'before_service' | 'after_service'; refund_mode?:'disabled'|'total_only'|'total_and_items'; created_by: string; currency?: string; enabled_modules?: string[]; first_amount_at?: string | null; id?: string; locale?: string; name: string; offline_hard_limit_hours?: number; offline_margin_hours?: number; operational_day_start?: string; time_zone?: string }
        Update: { accent?: string; cash_entry_mode?: 'exact' | 'received'; configuration_revision?: number; counter_payment_timing?: 'before_service' | 'after_service'; takeout_payment_timing?: 'before_service' | 'after_service'; refund_mode?:'disabled'|'total_only'|'total_and_items'; created_by?: string; currency?: string; enabled_modules?: string[]; first_amount_at?: string | null; id?: string; locale?: string; name?: string; offline_hard_limit_hours?: number; offline_margin_hours?: number; operational_day_start?: string; time_zone?: string }
        Relationships: []
      }
      test_operations: {
        Row: {
          author_id: string
          body: NonNullable<Json>
          business_id: string
          created_at: string
          operation_id: string
        }
        Insert: {
          author_id?: string
          body: NonNullable<Json>
          business_id: string
          created_at?: string
          operation_id: string
        }
        Update: {
          author_id?: string
          body?: NonNullable<Json>
          business_id?: string
          created_at?: string
          operation_id?: string
        }
        Relationships: [{
          foreignKeyName: 'test_operations_business_id_fkey'
          columns: ['business_id']
          isOneToOne: false
          referencedRelation: 'test_businesses'
          referencedColumns: ['id']
        }]
      }
      business_products: {
        Row: { active: boolean; business_id: string; created_at: string; id: string; name: string; price_minor_units: string; sale_mode: string; updated_at: string }
        Insert: { active?: boolean; business_id: string; created_at?: string; id?: string; name: string; price_minor_units: string; sale_mode: string; updated_at?: string }
        Update: { active?: boolean; business_id?: string; created_at?: string; id?: string; name?: string; price_minor_units?: string; sale_mode?: string; updated_at?: string }
        Relationships: []
      }
      business_devices: {
        Row: { acknowledged_at: string | null; authorization_snapshot: Json; authorized_user_ids: string[]; business_id: string; device_id: string; expires_at: string; id: string; lost_reason: string | null; name: string; prepared_at: string; prepared_by: string; revoked_at: string | null; status: string; synced_revision: number; turn_ends_at: string }
        Insert: { acknowledged_at?: string | null; authorization_snapshot: Json; authorized_user_ids: string[]; business_id: string; device_id: string; expires_at: string; id?: string; lost_reason?: string | null; name: string; prepared_at?: string; prepared_by: string; revoked_at?: string | null; status: string; synced_revision?: number; turn_ends_at: string }
        Update: { acknowledged_at?: string | null; authorization_snapshot?: Json; authorized_user_ids?: string[]; business_id?: string; device_id?: string; expires_at?: string; id?: string; lost_reason?: string | null; name?: string; prepared_at?: string; prepared_by?: string; revoked_at?: string | null; status?: string; synced_revision?: number; turn_ends_at?: string }
        Relationships: []
      }
      business_cash_registers: {
        Row: { business_id: string; closed_at: string | null; closed_by:string|null; closing_operation_id:string|null; expected_amount_minor_units:string|null; counted_amount_minor_units:string|null; difference_minor_units:string|null; review_status:string; unresolved_device_ids:string[]; closure_review_reason:string|null; id: string; opened_at: string; opened_by: string; opening_amount_minor_units: string; opening_operation_id: string; participating_device_ids: string[]; status: string }
        Insert: { business_id: string; closed_at?: string | null; closed_by?:string|null; closing_operation_id?:string|null; expected_amount_minor_units?:string|null; counted_amount_minor_units?:string|null; difference_minor_units?:string|null; review_status?:string; unresolved_device_ids?:string[]; closure_review_reason?:string|null; id?: string; opened_at?: string; opened_by: string; opening_amount_minor_units: string; opening_operation_id: string; participating_device_ids: string[]; status?: string }
        Update: { business_id?: string; closed_at?: string | null; closed_by?:string|null; closing_operation_id?:string|null; expected_amount_minor_units?:string|null; counted_amount_minor_units?:string|null; difference_minor_units?:string|null; review_status?:string; unresolved_device_ids?:string[]; closure_review_reason?:string|null; id?: string; opened_at?: string; opened_by?: string; opening_amount_minor_units?: string; opening_operation_id?: string; participating_device_ids?: string[]; status?: string }
        Relationships: []
      }
      business_accounts: {
        Row: { business_id: string; cancellation_operation_id: string | null; cancellation_reason: string | null; cash_entry_mode_at_open: 'exact' | 'received'; payment_timing_at_open: 'before_service' | 'after_service'; created_at: string; created_by: string; id: string; linked_from: string | null; name: string; opening_operation_id: string; paid_at: string | null; register_id: string; service_mode: string; service_status: string; status: string }
        Insert: { business_id: string; cancellation_operation_id?: string | null; cancellation_reason?: string | null; cash_entry_mode_at_open: 'exact' | 'received'; payment_timing_at_open?: 'before_service' | 'after_service'; created_at?: string; created_by: string; id?: string; linked_from?: string | null; name: string; opening_operation_id: string; paid_at?: string | null; register_id: string; service_mode: string; service_status?: string; status?: string }
        Update: { business_id?: string; cancellation_operation_id?: string | null; cancellation_reason?: string | null; cash_entry_mode_at_open?: 'exact' | 'received'; payment_timing_at_open?: 'before_service' | 'after_service'; created_at?: string; created_by?: string; id?: string; linked_from?: string | null; name?: string; opening_operation_id?: string; paid_at?: string | null; register_id?: string; service_mode?: string; service_status?: string; status?: string }
        Relationships: []
      }
      business_account_items: {
        Row: { account_id: string; business_id: string; created_at: string; created_by: string; delivered_at: string | null; delivery_operation_id: string | null; id: string; line_total_minor_units: string; operation_id: string; product_id: string; product_name: string; quantity: number | null; sale_mode: string; service_status: string; unit_price_minor_units: string }
        Insert: { account_id: string; business_id: string; created_at?: string; created_by: string; delivered_at?: string | null; delivery_operation_id?: string | null; id?: string; line_total_minor_units: string; operation_id: string; product_id: string; product_name: string; quantity?: number | null; sale_mode: string; service_status: string; unit_price_minor_units: string }
        Update: { account_id?: string; business_id?: string; created_at?: string; created_by?: string; delivered_at?: string | null; delivery_operation_id?: string | null; id?: string; line_total_minor_units?: string; operation_id?: string; product_id?: string; product_name?: string; quantity?: number | null; sale_mode?: string; service_status?: string; unit_price_minor_units?: string }
        Relationships: []
      }
      business_account_payments: {
        Row: { account_id: string; business_id: string; change_minor_units: string; created_at: string; created_by: string; device_id:string; recorded_at:string; time_reviewed_at:string|null; time_zone_at_operation:string;day_start_at_operation:string;operational_day:string; id: string; operation_id: string; received_minor_units: string; register_id: string; total_minor_units: string }
        Insert: { account_id: string; business_id: string; change_minor_units: string; created_at?: string; created_by: string; device_id:string; recorded_at?:string; time_reviewed_at?:string|null;time_zone_at_operation?:string;day_start_at_operation?:string;operational_day?:string; id?: string; operation_id: string; received_minor_units: string; register_id: string; total_minor_units: string }
        Update: { account_id?: string; business_id?: string; change_minor_units?: string; created_at?: string; created_by?: string; device_id?:string; recorded_at?:string; time_reviewed_at?:string|null;time_zone_at_operation?:string;day_start_at_operation?:string;operational_day?:string; id?: string; operation_id?: string; received_minor_units?: string; register_id?: string; total_minor_units?: string }
        Relationships: []
      }
      business_account_refunds: {
        Row: { id:string;business_id:string;payment_id:string;register_id:string;operation_id:string;requested_item_id:string|null;requested_quantity:number|null;amount_minor_units:string;reason:string;created_by:string;device_id:string;recorded_at:string;created_at:string;time_reviewed_at:string|null;time_zone_at_operation:string;day_start_at_operation:string;operational_day:string }
        Insert: { id?:string;business_id:string;payment_id:string;register_id:string;operation_id:string;requested_item_id?:string|null;requested_quantity?:number|null;amount_minor_units:string;reason:string;created_by:string;device_id:string;recorded_at:string;created_at?:string;time_reviewed_at?:string|null;time_zone_at_operation?:string;day_start_at_operation?:string;operational_day?:string }
        Update: { id?:string;business_id?:string;payment_id?:string;register_id?:string;operation_id?:string;requested_item_id?:string|null;requested_quantity?:number|null;amount_minor_units?:string;reason?:string;created_by?:string;device_id?:string;recorded_at?:string;created_at?:string;time_reviewed_at?:string|null;time_zone_at_operation?:string;day_start_at_operation?:string;operational_day?:string }
        Relationships: []
      }
      business_payment_corrections: {
        Row: { id:string;business_id:string;payment_id:string;operation_id:string;received_minor_units:string;reason:string;created_by:string;device_id:string;recorded_at:string;created_at:string;time_reviewed_at:string|null;time_zone_at_operation:string;day_start_at_operation:string;operational_day:string }
        Insert: { id?:string;business_id:string;payment_id:string;operation_id:string;received_minor_units:string;reason:string;created_by:string;device_id:string;recorded_at:string;created_at?:string;time_reviewed_at?:string|null;time_zone_at_operation?:string;day_start_at_operation?:string;operational_day?:string }
        Update: { id?:string;business_id?:string;payment_id?:string;operation_id?:string;received_minor_units?:string;reason?:string;created_by?:string;device_id?:string;recorded_at?:string;created_at?:string;time_reviewed_at?:string|null;time_zone_at_operation?:string;day_start_at_operation?:string;operational_day?:string }
        Relationships: []
      }
      business_account_refund_items: {
        Row:{refund_id:string;account_item_id:string;quantity:number|null;amount_minor_units:string}
        Insert:{refund_id:string;account_item_id:string;quantity?:number|null;amount_minor_units:string}
        Update:{refund_id?:string;account_item_id?:string;quantity?:number|null;amount_minor_units?:string}
        Relationships:[]
      }
      business_account_item_cancellations: {
        Row:{id:string;business_id:string;item_id:string;refund_id:string;operation_id:string;reason:string;created_by:string;device_id:string;recorded_at:string;created_at:string;time_reviewed_at:string|null;time_zone_at_operation:string;day_start_at_operation:string;operational_day:string}
        Insert:{id?:string;business_id:string;item_id:string;refund_id:string;operation_id:string;reason:string;created_by:string;device_id:string;recorded_at:string;created_at?:string;time_reviewed_at?:string|null;time_zone_at_operation?:string;day_start_at_operation?:string;operational_day?:string}
        Update:{id?:string;business_id?:string;item_id?:string;refund_id?:string;operation_id?:string;reason?:string;created_by?:string;device_id?:string;recorded_at?:string;created_at?:string;time_reviewed_at?:string|null;time_zone_at_operation?:string;day_start_at_operation?:string;operational_day?:string}
        Relationships:[]
      }
      business_cash_participants: {
        Row:{register_id:string;device_id:string;finished_at:string|null;finished_by:string|null}
        Insert:{register_id:string;device_id:string;finished_at?:string|null;finished_by?:string|null}
        Update:{register_id?:string;device_id?:string;finished_at?:string|null;finished_by?:string|null}
        Relationships:[]
      }
      business_cash_movements: {
        Row:{id:string;business_id:string;register_id:string;operation_id:string;direction:string;amount_minor_units:string;reason:string;created_by:string;device_id:string;permission:string;recorded_at:string;created_at:string;time_reviewed_at:string|null;time_zone_at_operation:string;day_start_at_operation:string;operational_day:string}
        Insert:{id?:string;business_id:string;register_id:string;operation_id:string;direction:string;amount_minor_units:string;reason:string;created_by:string;device_id:string;permission?:string;recorded_at:string;created_at?:string;time_reviewed_at?:string|null;time_zone_at_operation?:string;day_start_at_operation?:string;operational_day?:string}
        Update:{id?:string;business_id?:string;register_id?:string;operation_id?:string;direction?:string;amount_minor_units?:string;reason?:string;created_by?:string;device_id?:string;permission?:string;recorded_at?:string;created_at?:string;time_reviewed_at?:string|null;time_zone_at_operation?:string;day_start_at_operation?:string;operational_day?:string}
        Relationships:[]
      }
      business_operation_time_review_history: {
        Row:{id:string;business_id:string;source:string;operation_id:string;previous_recorded_at:string;corrected_recorded_at:string|null;decision:string;reason:string;permission:string;reviewed_by:string;reviewed_at:string}
        Insert:{id?:string;business_id:string;source:string;operation_id:string;previous_recorded_at:string;corrected_recorded_at?:string|null;decision:string;reason:string;permission?:string;reviewed_by:string;reviewed_at?:string}
        Update:{id?:string;business_id?:string;source?:string;operation_id?:string;previous_recorded_at?:string;corrected_recorded_at?:string|null;decision?:string;reason?:string;permission?:string;reviewed_by?:string;reviewed_at?:string}
        Relationships:[]
      }
      business_refund_reviews: {
        Row:{payment_id:string;business_id:string;outcome:string;duplicate_refund_id:string|null;reason:string;reviewed_by:string;reviewed_at:string}
        Insert:{payment_id:string;business_id:string;outcome:string;duplicate_refund_id?:string|null;reason:string;reviewed_by:string;reviewed_at?:string}
        Update:{payment_id?:string;business_id?:string;outcome?:string;duplicate_refund_id?:string|null;reason?:string;reviewed_by?:string;reviewed_at?:string}
        Relationships:[]
      }
      business_refund_review_history: {
        Row:{id:string;payment_id:string;business_id:string;outcome:string;duplicate_refund_id:string|null;reason:string;reviewed_by:string;permission:string;reviewed_at:string}
        Insert:{id?:string;payment_id:string;business_id:string;outcome:string;duplicate_refund_id?:string|null;reason:string;reviewed_by:string;permission?:string;reviewed_at?:string}
        Update:{id?:string;payment_id?:string;business_id?:string;outcome?:string;duplicate_refund_id?:string|null;reason?:string;reviewed_by?:string;permission?:string;reviewed_at?:string}
        Relationships:[]
      }
      business_cash_review_history: {
        Row:{id:string;business_id:string;register_id:string;outcome:string;reason:string;reviewed_by:string;permission:string;reviewed_at:string}
        Insert:{id?:string;business_id:string;register_id:string;outcome:string;reason:string;reviewed_by:string;permission?:string;reviewed_at?:string}
        Update:{id?:string;business_id?:string;register_id?:string;outcome?:string;reason?:string;reviewed_by?:string;permission?:string;reviewed_at?:string}
        Relationships:[]
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      create_test_business: { Args: { p_name: string }; Returns: string }
      create_test_operation: {
        Args: { p_body: Json; p_business_id: string; p_operation_id: string }
        Returns: Database['public']['Tables']['test_operations']['Row']
        SetofOptions: {
          from: '*'
          to: 'test_operations'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_business_setup: { Args: { p_accent: string; p_business_id: string; p_currency: string; p_day_start: string; p_enabled_modules: string[]; p_locale: string; p_name: string; p_time_zone: string }; Returns: undefined }
      update_business_configuration:{Args:{p_business_id:string;p_name:string;p_accent:string;p_currency:string;p_locale:string;p_time_zone:string;p_day_start:string;p_enabled_modules:string[];p_margin_hours:number;p_hard_limit_hours:number;p_cash_mode:string;p_counter_timing:string;p_takeout_timing:string;p_refund_mode:string};Returns:undefined}
      add_business_member_by_email: { Args: { p_business_id: string; p_email: string }; Returns: string }
      list_business_members: { Args: { p_business_id: string }; Returns: { email: string; permissions: Json; user_id: string }[] }
      set_business_member_permissions: { Args: { p_business_id: string; p_permissions: Json; p_user_id: string }; Returns: undefined }
      save_business_product: { Args: { p_active: boolean; p_business_id: string; p_name: string; p_price_minor_units: string; p_product_id: string | null; p_sale_mode: string }; Returns: string }
      member_has_permission: { Args: { p_business_id: string; p_permission: string }; Returns: boolean }
      prepare_business_device: { Args: { p_business_id: string; p_device_id: string; p_name: string; p_turn_ends_at: string; p_user_ids: string[] }; Returns: Database['public']['Tables']['business_devices']['Row'] }
      list_business_devices: { Args: { p_business_id: string }; Returns: Database['public']['Tables']['business_devices']['Row'][] }
      revoke_business_device: { Args: { p_business_id: string; p_device_id: string; p_lost: boolean; p_reason: string }; Returns: undefined }
      get_business_device_authorization: { Args: { p_business_id: string; p_device_id: string }; Returns: { acknowledged_at: string | null; expires_at: string; revoked_at: string | null; status: string }[] }
      acknowledge_business_device_revocation: { Args: { p_business_id: string; p_device_id: string }; Returns: undefined }
      acknowledge_business_device_sync: { Args: { p_business_id: string; p_device_id: string; p_revision: number; p_snapshot: Json }; Returns: undefined }
      get_business_device_snapshot: { Args: { p_business_id: string; p_device_id: string }; Returns: Json }
      open_business_cash: { Args: { p_actor_id: string; p_business_id: string; p_device_id: string; p_opening_amount: string; p_operation_id: string; p_participating_device_ids: string[] }; Returns: Database['public']['Tables']['business_cash_registers']['Row'] }
      get_open_business_cash: { Args: { p_business_id: string }; Returns: Database['public']['Tables']['business_cash_registers']['Row'][] }
      get_business_cash_summary:{Args:{p_business_id:string;p_device_id:string;p_actor_id:string};Returns:Json}
      finish_business_cash_participation:{Args:{p_register_id:string;p_device_id:string;p_actor_id:string};Returns:Database['public']['Tables']['business_cash_participants']['Row']}
      create_business_cash_movement:{Args:{p_operation_id:string;p_business_id:string;p_register_id:string;p_device_id:string;p_actor_id:string;p_direction:string;p_amount:string;p_reason:string;p_recorded_at?:string};Returns:Database['public']['Tables']['business_cash_movements']['Row']}
      list_business_device_sync_status:{Args:{p_business_id:string};Returns:{device_id:string;name:string;status:string;synced_revision:number;required_revision:number}[]}
      list_business_time_review_queue:{Args:{p_business_id:string};Returns:{source:string;operation_id:string;recorded_at:string;received_at:string;operational_day:string;actor:string;device_id:string}[]}
      review_business_operation_time:{Args:{p_business_id:string;p_source:string;p_operation_id:string;p_decision:string;p_corrected_at:string|null;p_reason:string};Returns:undefined}
      list_business_operation_time_review_history:{Args:{p_business_id:string};Returns:{source:string;operation_id:string;previous_recorded_at:string;corrected_recorded_at:string|null;decision:string;reason:string;permission:string;reviewed_by:string;reviewed_at:string}[]}
      list_business_refund_review_queue:{Args:{p_business_id:string};Returns:{payment_id:string;account_name:string;refunds:Json;outcome:string|null;reason:string|null}[]}
      review_business_refund_conflict:{Args:{p_business_id:string;p_payment_id:string;p_outcome:string;p_duplicate_operation_id:string|null;p_reason:string};Returns:undefined}
      list_business_refund_review_history:{Args:{p_business_id:string};Returns:{payment_id:string;outcome:string;duplicate_refund_id:string|null;reason:string;reviewed_by:string;permission:string;reviewed_at:string}[]}
      close_business_cash:{Args:{p_operation_id:string;p_business_id:string;p_device_id:string;p_actor_id:string;p_counted_amount:string;p_lost_device_reason?:string|null};Returns:Database['public']['Tables']['business_cash_registers']['Row']}
      list_business_pending_cash_reviews:{Args:{p_business_id:string};Returns:{register_id:string;closed_at:string;expected_amount_minor_units:string;counted_amount_minor_units:string;difference_minor_units:string;unresolved_device_ids:string[];reason:string}[]}
      resolve_business_cash_review:{Args:{p_business_id:string;p_register_id:string;p_outcome:string;p_reason:string};Returns:undefined}
      list_business_cash_review_history:{Args:{p_business_id:string};Returns:{register_id:string;outcome:string;reason:string;reviewed_by:string;permission:string;reviewed_at:string}[]}
      list_cash_participant_devices: { Args: { p_business_id: string }; Returns: { device_id: string; expires_at: string; name: string }[] }
      update_business_cash_entry_mode: { Args: { p_business_id: string; p_mode: 'exact' | 'received' }; Returns: undefined }
      update_business_payment_timing: { Args: { p_business_id: string; p_service_mode: string; p_timing: 'before_service' | 'after_service' }; Returns: undefined }
      update_business_refund_mode: { Args: { p_business_id: string; p_mode: 'disabled'|'total_only'|'total_and_items' }; Returns: undefined }
      update_business_sales_rules: { Args:{p_business_id:string;p_cash_mode:'exact'|'received';p_counter_timing:'before_service'|'after_service';p_takeout_timing:'before_service'|'after_service';p_refund_mode:'disabled'|'total_only'|'total_and_items'};Returns:undefined }
      create_business_refund: { Args: { p_operation_id:string;p_business_id:string;p_device_id:string;p_actor_id:string;p_payment_id:string;p_item_id:string|null;p_quantity:number|null;p_reason:string;p_recorded_at?:string }; Returns: Database['public']['Tables']['business_account_refunds']['Row'] }
      correct_business_payment: { Args: { p_operation_id:string;p_business_id:string;p_device_id:string;p_actor_id:string;p_payment_id:string;p_received:string;p_reason:string;p_recorded_at?:string }; Returns: Database['public']['Tables']['business_payment_corrections']['Row'] }
      cancel_paid_business_item:{Args:{p_operation_id:string;p_business_id:string;p_device_id:string;p_actor_id:string;p_item_id:string;p_reason:string;p_recorded_at?:string};Returns:Database['public']['Tables']['business_account_item_cancellations']['Row']}
      create_business_account: { Args: { p_actor_id: string; p_business_id: string; p_device_id: string; p_linked_from?: string | null; p_name: string; p_operation_id: string; p_service_mode: string }; Returns: Database['public']['Tables']['business_accounts']['Row'] }
      add_business_account_item: { Args: { p_account_id: string; p_actor_id: string; p_amount: string | null; p_business_id: string; p_delivered?: boolean; p_device_id: string; p_operation_id: string; p_product_id: string; p_quantity: number | null }; Returns: Database['public']['Tables']['business_account_items']['Row'] }
      pay_business_account: { Args: { p_account_id: string; p_actor_id: string; p_business_id: string; p_device_id: string; p_operation_id: string; p_received: string;p_recorded_at?:string }; Returns: Database['public']['Tables']['business_account_payments']['Row'] }
      cancel_empty_business_account: { Args: { p_account_id: string; p_actor_id: string; p_business_id: string; p_device_id: string; p_operation_id: string; p_reason: string }; Returns: Database['public']['Tables']['business_accounts']['Row'] }
      list_business_accounts: { Args: { p_business_id: string }; Returns: Database['public']['Tables']['business_accounts']['Row'][] }
      list_business_account_items: { Args: { p_account_id: string }; Returns: Database['public']['Tables']['business_account_items']['Row'][] }
      mark_business_item_delivered: { Args: { p_actor_id: string; p_business_id: string; p_device_id: string; p_item_id: string; p_operation_id: string }; Returns: Database['public']['Tables']['business_account_items']['Row'] }
      list_business_paid_accounts: { Args: { p_business_id: string }; Returns: { id: string; name: string; paid_at: string }[] }
      get_business_receipt: { Args: { p_account_id: string }; Returns: Json }
      update_offline_authorization_limits: { Args: { p_business_id: string; p_hard_limit_hours: number; p_margin_hours: number }; Returns: undefined }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
