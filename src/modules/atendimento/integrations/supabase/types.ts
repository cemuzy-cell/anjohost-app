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
      ai_trainings: {
        Row: {
          active: boolean
          audience: string
          created_at: string
          created_by: string | null
          example_reply: string | null
          guidance: string
          id: string
          situation: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          active?: boolean
          audience?: string
          created_at?: string
          created_by?: string | null
          example_reply?: string | null
          guidance?: string
          id?: string
          situation: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          audience?: string
          created_at?: string
          created_by?: string | null
          example_reply?: string | null
          guidance?: string
          id?: string
          situation?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      conversation_events: {
        Row: {
          actor_id: string | null
          conversation_id: string
          created_at: string
          id: string
          kind: string
          target_id: string | null
        }
        Insert: {
          actor_id?: string | null
          conversation_id: string
          created_at?: string
          id?: string
          kind: string
          target_id?: string | null
        }
        Update: {
          actor_id?: string | null
          conversation_id?: string
          created_at?: string
          id?: string
          kind?: string
          target_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversation_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_events_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_events_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_hub_links: {
        Row: {
          conversation_id: string
          created_at: string
          created_by: string | null
          hub_id: string
          id: string
          kind: string
          label: string
        }
        Insert: {
          conversation_id: string
          created_at?: string
          created_by?: string | null
          hub_id: string
          id?: string
          kind: string
          label?: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          created_by?: string | null
          hub_id?: string
          id?: string
          kind?: string
          label?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_hub_links_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          assigned_at: string | null
          assigned_to: string | null
          channel: Database["public"]["Enums"]["channel"]
          check_in: string | null
          check_out: string | null
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          external_id: string
          external_updated_at: string | null
          id: string
          is_group: boolean
          last_inbound_at: string | null
          last_message_at: string | null
          last_message_direction: string | null
          last_message_preview: string | null
          listing_name: string | null
          reopened_at: string | null
          reply_module: string | null
          reservation_code: string | null
          source: string
          status: string
          unread_count: number
          updated_at: string
        }
        Insert: {
          assigned_at?: string | null
          assigned_to?: string | null
          channel: Database["public"]["Enums"]["channel"]
          check_in?: string | null
          check_out?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          external_id: string
          external_updated_at?: string | null
          id?: string
          is_group?: boolean
          last_inbound_at?: string | null
          last_message_at?: string | null
          last_message_direction?: string | null
          last_message_preview?: string | null
          listing_name?: string | null
          reopened_at?: string | null
          reply_module?: string | null
          reservation_code?: string | null
          source: string
          status?: string
          unread_count?: number
          updated_at?: string
        }
        Update: {
          assigned_at?: string | null
          assigned_to?: string | null
          channel?: Database["public"]["Enums"]["channel"]
          check_in?: string | null
          check_out?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          external_id?: string
          external_updated_at?: string | null
          id?: string
          is_group?: boolean
          last_inbound_at?: string | null
          last_message_at?: string | null
          last_message_direction?: string | null
          last_message_preview?: string | null
          listing_name?: string | null
          reopened_at?: string | null
          reply_module?: string | null
          reservation_code?: string | null
          source?: string
          status?: string
          unread_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_state: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          direction: string
          error: string | null
          external_id: string | null
          id: string
          media_id: string | null
          media_mime: string | null
          media_name: string | null
          media_type: string | null
          sender_name: string | null
          sent_by: string | null
          sent_via: string
          status: string | null
          status_at: Json
        }
        Insert: {
          body?: string
          conversation_id: string
          created_at?: string
          direction: string
          error?: string | null
          external_id?: string | null
          id?: string
          media_id?: string | null
          media_mime?: string | null
          media_name?: string | null
          media_type?: string | null
          sender_name?: string | null
          sent_by?: string | null
          sent_via?: string
          status?: string | null
          status_at?: Json
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          direction?: string
          error?: string | null
          external_id?: string | null
          id?: string
          media_id?: string | null
          media_mime?: string | null
          media_name?: string | null
          media_type?: string | null
          sender_name?: string | null
          sent_by?: string | null
          sent_via?: string
          status?: string | null
          status_at?: Json
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          approved: boolean
          created_at: string
          email: string | null
          full_name: string
          id: string
        }
        Insert: {
          approved?: boolean
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
        }
        Update: {
          approved?: boolean
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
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
      whatsapp_webhook_events: {
        Row: {
          attempts: number
          delivery_id: string
          event: string
          id: string
          line: string | null
          next_attempt_at: string
          payload: Json
          processed_at: string | null
          processing_error: string | null
          received_at: string
          ref_id: string | null
        }
        Insert: {
          attempts?: number
          delivery_id: string
          event: string
          id?: string
          line?: string | null
          next_attempt_at?: string
          payload: Json
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
          ref_id?: string | null
        }
        Update: {
          attempts?: number
          delivery_id?: string
          event?: string
          id?: string
          line?: string | null
          next_attempt_at?: string
          payload?: Json
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
          ref_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_message_status: {
        Args: {
          p_error: string
          p_external_id: string
          p_status: string
          p_ts: string
        }
        Returns: boolean
      }
      claim_conversation: { Args: { p_id: string }; Returns: undefined }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      ingest_message: {
        Args: {
          p_body: string
          p_channel: Database["public"]["Enums"]["channel"]
          p_contact_name: string
          p_contact_phone: string
          p_conv_external_id: string
          p_created_at: string
          p_direction: string
          p_mark_unread?: boolean
          p_media_id: string
          p_media_type: string
          p_msg_external_id: string
          p_sender_name: string
          p_sent_via: string
          p_source: string
          p_status: string
        }
        Returns: string
      }
      is_approved: { Args: { _user_id: string }; Returns: boolean }
      is_demo: { Args: { _user_id: string }; Returns: boolean }
      is_master: { Args: { _user_id: string }; Returns: boolean }
      mark_conversation_read: { Args: { p_id: string }; Returns: undefined }
      record_outbound_image: {
        Args: {
          p_body: string
          p_conversation_id: string
          p_error: string
          p_external_id: string
          p_media_id: string
          p_mime: string
          p_name: string
          p_sender_name: string
          p_sent_by: string
          p_status: string
        }
        Returns: string
      }
      record_outbound_message: {
        Args: {
          p_body: string
          p_conversation_id: string
          p_error: string
          p_external_id: string
          p_sender_name: string
          p_sent_by: string
          p_status: string
        }
        Returns: string
      }
      release_conversation: { Args: { p_id: string }; Returns: undefined }
      set_conversation_status: {
        Args: { p_id: string; p_status: string }
        Returns: undefined
      }
      set_message_media: {
        Args: {
          p_external_id: string
          p_media_id: string
          p_mime: string
          p_name: string
        }
        Returns: boolean
      }
      transfer_conversation: {
        Args: { p_id: string; p_user: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "atendente" | "master" | "demo"
      channel:
        | "airbnb"
        | "booking"
        | "guesty_outros"
        | "whatsapp_hospede"
        | "whatsapp_proprietario"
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
      app_role: ["admin", "atendente", "master", "demo"],
      channel: [
        "airbnb",
        "booking",
        "guesty_outros",
        "whatsapp_hospede",
        "whatsapp_proprietario",
      ],
    },
  },
} as const
