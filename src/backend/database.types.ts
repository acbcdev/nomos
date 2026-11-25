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
        Row: { accent: string; configuration_revision: number; created_by: string; currency: string; enabled_modules: string[]; first_amount_at: string | null; id: string; locale: string; name: string; offline_hard_limit_hours: number; offline_margin_hours: number; operational_day_start: string; time_zone: string }
        Insert: { accent?: string; configuration_revision?: number; created_by: string; currency?: string; enabled_modules?: string[]; first_amount_at?: string | null; id?: string; locale?: string; name: string; offline_hard_limit_hours?: number; offline_margin_hours?: number; operational_day_start?: string; time_zone?: string }
        Update: { accent?: string; configuration_revision?: number; created_by?: string; currency?: string; enabled_modules?: string[]; first_amount_at?: string | null; id?: string; locale?: string; name?: string; offline_hard_limit_hours?: number; offline_margin_hours?: number; operational_day_start?: string; time_zone?: string }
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
      update_offline_authorization_limits: { Args: { p_business_id: string; p_hard_limit_hours: number; p_margin_hours: number }; Returns: undefined }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
