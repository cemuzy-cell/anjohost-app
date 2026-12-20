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
      checkins: {
        Row: {
          assigned_to: string | null
          booked_at: string | null
          channel: string | null
          checkin_at: string
          checkout_at: string | null
          cleaning_checked_by: string | null
          cleaning_done: boolean
          cleaning_done_at: string | null
          code_received: boolean
          code_received_at: string | null
          code_received_by: string | null
          code_sent: boolean
          code_sent_at: string | null
          code_sent_by: string | null
          confirmation_code: string | null
          created_at: string
          docs_checked_by: string | null
          docs_requested: boolean
          docs_requested_at: string | null
          docs_requested_by: string | null
          docs_sent: boolean
          docs_sent_at: string | null
          external_id: string | null
          guest_arrival_time: string | null
          guest_name: string
          guest_phone: string | null
          guests_count: number | null
          id: string
          in_person: boolean
          listing_id: string | null
          notes: string
          property: string
          source: string
          status: Database["public"]["Enums"]["checkin_status"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          assigned_to?: string | null
          booked_at?: string | null
          channel?: string | null
          checkin_at: string
          checkout_at?: string | null
          cleaning_checked_by?: string | null
          cleaning_done?: boolean
          cleaning_done_at?: string | null
          code_received?: boolean
          code_received_at?: string | null
          code_received_by?: string | null
          code_sent?: boolean
          code_sent_at?: string | null
          code_sent_by?: string | null
          confirmation_code?: string | null
          created_at?: string
          docs_checked_by?: string | null
          docs_requested?: boolean
          docs_requested_at?: string | null
          docs_requested_by?: string | null
          docs_sent?: boolean
          docs_sent_at?: string | null
          external_id?: string | null
          guest_arrival_time?: string | null
          guest_name: string
          guest_phone?: string | null
          guests_count?: number | null
          id?: string
          in_person?: boolean
          listing_id?: string | null
          notes?: string
          property?: string
          source?: string
          status?: Database["public"]["Enums"]["checkin_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          assigned_to?: string | null
          booked_at?: string | null
          channel?: string | null
          checkin_at?: string
          checkout_at?: string | null
          cleaning_checked_by?: string | null
          cleaning_done?: boolean
          cleaning_done_at?: string | null
          code_received?: boolean
          code_received_at?: string | null
          code_received_by?: string | null
          code_sent?: boolean
          code_sent_at?: string | null
          code_sent_by?: string | null
          confirmation_code?: string | null
          created_at?: string
          docs_checked_by?: string | null
          docs_requested?: boolean
          docs_requested_at?: string | null
          docs_requested_by?: string | null
          docs_sent?: boolean
          docs_sent_at?: string | null
          external_id?: string | null
          guest_arrival_time?: string | null
          guest_name?: string
          guest_phone?: string | null
          guests_count?: number | null
          id?: string
          in_person?: boolean
          listing_id?: string | null
          notes?: string
          property?: string
          source?: string
          status?: Database["public"]["Enums"]["checkin_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      daily_shifts: {
        Row: {
          created_at: string
          id: string
          period: Database["public"]["Enums"]["work_period"]
          updated_at: string
          user_id: string
          work_date: string
        }
        Insert: {
          created_at?: string
          id?: string
          period: Database["public"]["Enums"]["work_period"]
          updated_at?: string
          user_id?: string
          work_date: string
        }
        Update: {
          created_at?: string
          id?: string
          period?: Database["public"]["Enums"]["work_period"]
          updated_at?: string
          user_id?: string
          work_date?: string
        }
        Relationships: []
      }
      demand_photos: {
        Row: {
          created_at: string
          created_by: string | null
          demand_id: string
          id: string
          path: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          demand_id: string
          id?: string
          path: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          demand_id?: string
          id?: string
          path?: string
        }
        Relationships: [
          {
            foreignKeyName: "demand_photos_demand_id_fkey"
            columns: ["demand_id"]
            isOneToOne: false
            referencedRelation: "demands"
            referencedColumns: ["id"]
          },
        ]
      }
      demand_updates: {
        Row: {
          created_at: string
          demand_id: string
          id: string
          note: string
          status: Database["public"]["Enums"]["demand_status"] | null
          user_id: string
        }
        Insert: {
          created_at?: string
          demand_id: string
          id?: string
          note: string
          status?: Database["public"]["Enums"]["demand_status"] | null
          user_id?: string
        }
        Update: {
          created_at?: string
          demand_id?: string
          id?: string
          note?: string
          status?: Database["public"]["Enums"]["demand_status"] | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "demand_updates_demand_id_fkey"
            columns: ["demand_id"]
            isOneToOne: false
            referencedRelation: "demands"
            referencedColumns: ["id"]
          },
        ]
      }
      demands: {
        Row: {
          access_at: string | null
          access_mode: Database["public"]["Enums"]["demand_access"] | null
          assigned_to: string | null
          category: Database["public"]["Enums"]["demand_category"]
          checkin_id: string | null
          code: number
          created_at: string
          created_by: string
          description: string
          external_id: string | null
          finalized_at: string | null
          finalized_by: string | null
          forwarded_to: string | null
          guest_name: string | null
          guest_phone: string | null
          id: string
          listing_id: string | null
          origin_id: string | null
          outcome: Database["public"]["Enums"]["demand_outcome"] | null
          pending_reason: string | null
          priority: Database["public"]["Enums"]["demand_priority"]
          property: string
          provider_company: string | null
          provider_id: string | null
          provider_name: string | null
          provider_phone: string | null
          reservation_code: string | null
          result: string | null
          shift: Database["public"]["Enums"]["shift_kind"]
          status: Database["public"]["Enums"]["demand_status"]
          store: Database["public"]["Enums"]["staff_team"] | null
          subcategory: string | null
          title: string
          updated_at: string
        }
        Insert: {
          access_at?: string | null
          access_mode?: Database["public"]["Enums"]["demand_access"] | null
          assigned_to?: string | null
          category: Database["public"]["Enums"]["demand_category"]
          checkin_id?: string | null
          code?: never
          created_at?: string
          created_by?: string
          description?: string
          external_id?: string | null
          finalized_at?: string | null
          finalized_by?: string | null
          forwarded_to?: string | null
          guest_name?: string | null
          guest_phone?: string | null
          id?: string
          listing_id?: string | null
          origin_id?: string | null
          outcome?: Database["public"]["Enums"]["demand_outcome"] | null
          pending_reason?: string | null
          priority?: Database["public"]["Enums"]["demand_priority"]
          property?: string
          provider_company?: string | null
          provider_id?: string | null
          provider_name?: string | null
          provider_phone?: string | null
          reservation_code?: string | null
          result?: string | null
          shift?: Database["public"]["Enums"]["shift_kind"]
          status?: Database["public"]["Enums"]["demand_status"]
          store?: Database["public"]["Enums"]["staff_team"] | null
          subcategory?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          access_at?: string | null
          access_mode?: Database["public"]["Enums"]["demand_access"] | null
          assigned_to?: string | null
          category?: Database["public"]["Enums"]["demand_category"]
          checkin_id?: string | null
          code?: never
          created_at?: string
          created_by?: string
          description?: string
          external_id?: string | null
          finalized_at?: string | null
          finalized_by?: string | null
          forwarded_to?: string | null
          guest_name?: string | null
          guest_phone?: string | null
          id?: string
          listing_id?: string | null
          origin_id?: string | null
          outcome?: Database["public"]["Enums"]["demand_outcome"] | null
          pending_reason?: string | null
          priority?: Database["public"]["Enums"]["demand_priority"]
          property?: string
          provider_company?: string | null
          provider_id?: string | null
          provider_name?: string | null
          provider_phone?: string | null
          reservation_code?: string | null
          result?: string | null
          shift?: Database["public"]["Enums"]["shift_kind"]
          status?: Database["public"]["Enums"]["demand_status"]
          store?: Database["public"]["Enums"]["staff_team"] | null
          subcategory?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "demands_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: false
            referencedRelation: "checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demands_forwarded_to_fkey"
            columns: ["forwarded_to"]
            isOneToOne: false
            referencedRelation: "demands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demands_origin_id_fkey"
            columns: ["origin_id"]
            isOneToOne: false
            referencedRelation: "demands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demands_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "service_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      guesty_listings: {
        Row: {
          active: boolean
          id: string
          name: string
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          id: string
          name: string
          title?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          id?: string
          name?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      integration_state: {
        Row: {
          access_token: string | null
          last_error: string | null
          last_synced_at: string | null
          provider: string
          stays_synced_at: string | null
          token_expires_at: string | null
          updated_at: string
        }
        Insert: {
          access_token?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          provider: string
          stays_synced_at?: string | null
          token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          access_token?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          provider?: string
          stays_synced_at?: string | null
          token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          last_seen_at: string | null
        }
        Insert: {
          created_at?: string
          email?: string
          full_name?: string
          id: string
          last_seen_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          last_seen_at?: string | null
        }
        Relationships: []
      }
      service_providers: {
        Row: {
          active: boolean
          company: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          notes: string
          phone: string
          specialty: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          company?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          notes?: string
          phone?: string
          specialty?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          company?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          notes?: string
          phone?: string
          specialty?: string
          updated_at?: string
        }
        Relationships: []
      }
      shift_handovers: {
        Row: {
          created_at: string
          demand_ids: string[]
          from_user: string
          id: string
          received_at: string | null
          received_by: string | null
          received_note: string | null
          shift: Database["public"]["Enums"]["shift_kind"]
          shift_date: string
          status: Database["public"]["Enums"]["handover_status"]
          summary: string
        }
        Insert: {
          created_at?: string
          demand_ids?: string[]
          from_user?: string
          id?: string
          received_at?: string | null
          received_by?: string | null
          received_note?: string | null
          shift: Database["public"]["Enums"]["shift_kind"]
          shift_date?: string
          status?: Database["public"]["Enums"]["handover_status"]
          summary: string
        }
        Update: {
          created_at?: string
          demand_ids?: string[]
          from_user?: string
          id?: string
          received_at?: string | null
          received_by?: string | null
          received_note?: string | null
          shift?: Database["public"]["Enums"]["shift_kind"]
          shift_date?: string
          status?: Database["public"]["Enums"]["handover_status"]
          summary?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          team: Database["public"]["Enums"]["staff_team"] | null
          user_id: string
          work_end: number | null
          work_start: number | null
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          team?: Database["public"]["Enums"]["staff_team"] | null
          user_id: string
          work_end?: number | null
          work_start?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          team?: Database["public"]["Enums"]["staff_team"] | null
          user_id?: string
          work_end?: number | null
          work_start?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_manager: { Args: { _user_id: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      touch_last_seen: { Args: never; Returns: undefined }
    }
    Enums: {
      app_role: "master" | "supervisor" | "operador" | "estagiario"
      checkin_status:
        | "previsto"
        | "realizado"
        | "atrasado"
        | "problema"
        | "cancelado"
      demand_access:
        | "sem_hospede"
        | "com_hospede"
        | "entrada_autorizada"
        | "hora_marcada"
      demand_category:
        | "atendimento"
        | "manutencao"
        | "utilidades"
        | "proprietario"
        | "mao_de_obra"
        | "diversas"
      demand_outcome:
        | "atendida"
        | "repassada_manutencao"
        | "repassada_especializado"
      demand_priority: "baixa" | "media" | "alta" | "urgente"
      demand_status: "aberta" | "em_andamento" | "pendente" | "finalizada"
      handover_status: "enviado" | "recebido"
      shift_kind: "day" | "night"
      staff_team: "centro" | "copacabana"
      work_period: "manha" | "tarde" | "hibrido"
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
      app_role: ["master", "supervisor", "operador", "estagiario"],
      checkin_status: [
        "previsto",
        "realizado",
        "atrasado",
        "problema",
        "cancelado",
      ],
      demand_access: [
        "sem_hospede",
        "com_hospede",
        "entrada_autorizada",
        "hora_marcada",
      ],
      demand_category: [
        "atendimento",
        "manutencao",
        "utilidades",
        "proprietario",
        "mao_de_obra",
        "diversas",
      ],
      demand_outcome: [
        "atendida",
        "repassada_manutencao",
        "repassada_especializado",
      ],
      demand_priority: ["baixa", "media", "alta", "urgente"],
      demand_status: ["aberta", "em_andamento", "pendente", "finalizada"],
      handover_status: ["enviado", "recebido"],
      shift_kind: ["day", "night"],
      staff_team: ["centro", "copacabana"],
      work_period: ["manha", "tarde", "hibrido"],
    },
  },
} as const
