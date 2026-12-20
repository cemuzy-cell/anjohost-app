export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      appointment_slots: {
        Row: {
          booked_at: string | null
          booked_by: string | null
          booked_property_id: string | null
          booked_subject: string | null
          created_at: string
          created_by: string | null
          duration_min: number
          id: string
          note: string | null
          service: string
          starts_at: string
        }
        Insert: {
          booked_at?: string | null
          booked_by?: string | null
          booked_property_id?: string | null
          booked_subject?: string | null
          created_at?: string
          created_by?: string | null
          duration_min?: number
          id?: string
          note?: string | null
          service: string
          starts_at: string
        }
        Update: {
          booked_at?: string | null
          booked_by?: string | null
          booked_property_id?: string | null
          booked_subject?: string | null
          created_at?: string
          created_by?: string | null
          duration_min?: number
          id?: string
          note?: string | null
          service?: string
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_slots_booked_property_id_fkey"
            columns: ["booked_property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_reports: {
        Row: {
          checklist: Json
          cleaner_name: string | null
          created_at: string
          external_id: string | null
          finished_at: string
          id: string
          media: Json
          notes: string | null
          property_id: string
        }
        Insert: {
          checklist?: Json
          cleaner_name?: string | null
          created_at?: string
          external_id?: string | null
          finished_at?: string
          id?: string
          media?: Json
          notes?: string | null
          property_id: string
        }
        Update: {
          checklist?: Json
          cleaner_name?: string | null
          created_at?: string
          external_id?: string | null
          finished_at?: string
          id?: string
          media?: Json
          notes?: string | null
          property_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_reports_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_tokens: {
        Row: {
          expires_at: string
          name: string
          token: string
          updated_at: string
        }
        Insert: {
          expires_at: string
          name: string
          token: string
          updated_at?: string
        }
        Update: {
          expires_at?: string
          name?: string
          token?: string
          updated_at?: string
        }
        Relationships: []
      }
      market_occupancy: {
        Row: {
          date: string
          occupancy: number | null
          occupancy_ly: number | null
          scope: string
          updated_at: string
        }
        Insert: {
          date: string
          occupancy?: number | null
          occupancy_ly?: number | null
          scope: string
          updated_at?: string
        }
        Update: {
          date?: string
          occupancy?: number | null
          occupancy_ly?: number | null
          scope?: string
          updated_at?: string
        }
        Relationships: []
      }
      owner_blocks: {
        Row: {
          created_at: string
          created_by: string | null
          end_date: string
          guest_full_name: string | null
          guest_phone: string | null
          guests_count: number | null
          guesty_error: string | null
          guesty_listing_ids: string | null
          guesty_synced: boolean
          guesty_synced_at: string | null
          id: string
          kind: string
          note: string | null
          property_id: string
          start_date: string
          stays_block_id: string | null
          stays_error: string | null
          stays_synced: boolean
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          end_date: string
          guest_full_name?: string | null
          guest_phone?: string | null
          guests_count?: number | null
          guesty_error?: string | null
          guesty_listing_ids?: string | null
          guesty_synced?: boolean
          guesty_synced_at?: string | null
          id?: string
          kind?: string
          note?: string | null
          property_id: string
          start_date: string
          stays_block_id?: string | null
          stays_error?: string | null
          stays_synced?: boolean
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_date?: string
          guest_full_name?: string | null
          guest_phone?: string | null
          guests_count?: number | null
          guesty_error?: string | null
          guesty_listing_ids?: string | null
          guesty_synced?: boolean
          guesty_synced_at?: string | null
          id?: string
          kind?: string
          note?: string | null
          property_id?: string
          start_date?: string
          stays_block_id?: string | null
          stays_error?: string | null
          stays_synced?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "owner_blocks_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
        }
        Relationships: []
      }
      properties: {
        Row: {
          admin_fee_pct: number
          airbnb_url: string | null
          area_m2: number
          city: string | null
          contract_start: string | null
          created_at: string
          guesty_listing_id: string | null
          id: string
          name: string
          neighborhood: string | null
          owner_id: string | null
          photo_url: string | null
          rating: number | null
          retain_admin_fee: boolean
          retain_cleaning_fee: boolean
          reviews_count: number | null
          sale_value_base: number
          stays_listing_id: string | null
          stays_url: string | null
          traditional_rent: number
        }
        Insert: {
          admin_fee_pct?: number
          airbnb_url?: string | null
          area_m2?: number
          city?: string | null
          contract_start?: string | null
          created_at?: string
          guesty_listing_id?: string | null
          id?: string
          name: string
          neighborhood?: string | null
          owner_id?: string | null
          photo_url?: string | null
          rating?: number | null
          retain_admin_fee?: boolean
          retain_cleaning_fee?: boolean
          reviews_count?: number | null
          sale_value_base?: number
          stays_listing_id?: string | null
          stays_url?: string | null
          traditional_rent?: number
        }
        Update: {
          admin_fee_pct?: number
          airbnb_url?: string | null
          area_m2?: number
          city?: string | null
          contract_start?: string | null
          created_at?: string
          guesty_listing_id?: string | null
          id?: string
          name?: string
          neighborhood?: string | null
          owner_id?: string | null
          photo_url?: string | null
          rating?: number | null
          retain_admin_fee?: boolean
          retain_cleaning_fee?: boolean
          reviews_count?: number | null
          sale_value_base?: number
          stays_listing_id?: string | null
          stays_url?: string | null
          traditional_rent?: number
        }
        Relationships: []
      }
      property_costs: {
        Row: {
          amount: number
          category: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          month: string
          property_id: string
        }
        Insert: {
          amount?: number
          category: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          month: string
          property_id: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          month?: string
          property_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_costs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_owners: {
        Row: {
          created_at: string
          property_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          property_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          property_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_owners_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      region_m2_index: {
        Row: {
          id: string
          month: string
          neighborhood: string
          price_m2: number
          source: string | null
        }
        Insert: {
          id?: string
          month: string
          neighborhood: string
          price_m2: number
          source?: string | null
        }
        Update: {
          id?: string
          month?: string
          neighborhood?: string
          price_m2?: number
          source?: string | null
        }
        Relationships: []
      }
      reservations: {
        Row: {
          base_value: number | null
          channel: string | null
          channel_fee: number | null
          check_in: string
          check_out: string
          cleaning_fee: number | null
          guest_name: string | null
          guesty_id: string | null
          id: string
          override_note: string | null
          override_value: number | null
          property_id: string
          status: string | null
          stays_id: string | null
          synced_at: string | null
          total_value: number
        }
        Insert: {
          base_value?: number | null
          channel?: string | null
          channel_fee?: number | null
          check_in: string
          check_out: string
          cleaning_fee?: number | null
          guest_name?: string | null
          guesty_id?: string | null
          id?: string
          override_note?: string | null
          override_value?: number | null
          property_id: string
          status?: string | null
          stays_id?: string | null
          synced_at?: string | null
          total_value?: number
        }
        Update: {
          base_value?: number | null
          channel?: string | null
          channel_fee?: number | null
          check_in?: string
          check_out?: string
          cleaning_fee?: number | null
          guest_name?: string | null
          guesty_id?: string | null
          id?: string
          override_note?: string | null
          override_value?: number | null
          property_id?: string
          status?: string | null
          stays_id?: string | null
          synced_at?: string | null
          total_value?: number
        }
        Relationships: [
          {
            foreignKeyName: "reservations_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_state: {
        Row: {
          cursor_at: string | null
          info: Json
          last_ok: boolean | null
          last_run_at: string | null
          name: string
          updated_at: string
        }
        Insert: {
          cursor_at?: string | null
          info?: Json
          last_ok?: boolean | null
          last_run_at?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          cursor_at?: string | null
          info?: Json
          last_ok?: boolean | null
          last_run_at?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      sync_tokens: {
        Row: {
          name: string
          token: string
        }
        Insert: {
          name: string
          token?: string
        }
        Update: {
          name?: string
          token?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      book_appointment_slot: {
        Args: { _property: string; _slot: string; _subject: string }
        Returns: undefined
      }
      can_access_property: { Args: { _pid: string }; Returns: boolean }
      cancel_appointment_booking: {
        Args: { _slot: string }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_finance: { Args: { _uid: string }; Returns: boolean }
      is_property_owner: {
        Args: { _pid: string; _uid: string }
        Returns: boolean
      }
      is_staff: { Args: { _uid: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "owner" | "supervisor" | "finance"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "owner", "supervisor", "finance"],
    },
  },
} as const
