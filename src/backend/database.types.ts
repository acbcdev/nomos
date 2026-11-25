// Public schema from Supabase CLI 3.4.0; unused generated helper exports omitted.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      business_members: {
        Row: { business_id: string; can_write: boolean; user_id: string }
        Insert: { business_id: string; can_write?: boolean; user_id: string }
        Update: { business_id?: string; can_write?: boolean; user_id?: string }
        Relationships: [{
          foreignKeyName: 'business_members_business_id_fkey'
          columns: ['business_id']
          isOneToOne: false
          referencedRelation: 'test_businesses'
          referencedColumns: ['id']
        }]
      }
      test_businesses: {
        Row: { created_by: string; id: string; name: string }
        Insert: { created_by: string; id?: string; name: string }
        Update: { created_by?: string; id?: string; name?: string }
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
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
