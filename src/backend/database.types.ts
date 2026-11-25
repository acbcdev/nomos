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
        Row: { accent: string; created_by: string; currency: string; enabled_modules: string[]; first_amount_at: string | null; id: string; locale: string; name: string; operational_day_start: string; time_zone: string }
        Insert: { accent?: string; created_by: string; currency?: string; enabled_modules?: string[]; first_amount_at?: string | null; id?: string; locale?: string; name: string; operational_day_start?: string; time_zone?: string }
        Update: { accent?: string; created_by?: string; currency?: string; enabled_modules?: string[]; first_amount_at?: string | null; id?: string; locale?: string; name?: string; operational_day_start?: string; time_zone?: string }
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
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
