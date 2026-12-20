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
      acomodacoes: {
        Row: {
          apelido: string
          bairro: string
          created_at: string
          distrato: string | null
          distrato_em: string | null
          doc_checkin: string | null
          doc_para_quem: string | null
          doc_por_onde: string | null
          documento: string | null
          em_distrato: boolean
          endereco: string | null
          fotos: string[]
          fotos_comodos: Json
          grupo_whatsapp: string | null
          guests: string | null
          guesty_id: string | null
          id: string
          in_out: string | null
          infos: string | null
          link_airbnb: string | null
          link_booking: string | null
          link_suhcasa: string | null
          nome: string
          ordem: number
          portaria: string | null
          predio: string | null
          proprietario: string | null
          proprietario_telefone: string | null
          senha_master: string | null
          senha_padrao: string | null
          senha_usuario: string | null
          texto_automatico: string | null
          texto_liberado: string | null
          tipo_cama: string | null
          updated_at: string
          wifi: string | null
        }
        Insert: {
          apelido?: string
          bairro?: string
          created_at?: string
          distrato?: string | null
          distrato_em?: string | null
          doc_checkin?: string | null
          doc_para_quem?: string | null
          doc_por_onde?: string | null
          documento?: string | null
          em_distrato?: boolean
          endereco?: string | null
          fotos?: string[]
          fotos_comodos?: Json
          grupo_whatsapp?: string | null
          guests?: string | null
          guesty_id?: string | null
          id?: string
          in_out?: string | null
          infos?: string | null
          link_airbnb?: string | null
          link_booking?: string | null
          link_suhcasa?: string | null
          nome?: string
          ordem?: number
          portaria?: string | null
          predio?: string | null
          proprietario?: string | null
          proprietario_telefone?: string | null
          senha_master?: string | null
          senha_padrao?: string | null
          senha_usuario?: string | null
          texto_automatico?: string | null
          texto_liberado?: string | null
          tipo_cama?: string | null
          updated_at?: string
          wifi?: string | null
        }
        Update: {
          apelido?: string
          bairro?: string
          created_at?: string
          distrato?: string | null
          distrato_em?: string | null
          doc_checkin?: string | null
          doc_para_quem?: string | null
          doc_por_onde?: string | null
          documento?: string | null
          em_distrato?: boolean
          endereco?: string | null
          fotos?: string[]
          fotos_comodos?: Json
          grupo_whatsapp?: string | null
          guests?: string | null
          guesty_id?: string | null
          id?: string
          in_out?: string | null
          infos?: string | null
          link_airbnb?: string | null
          link_booking?: string | null
          link_suhcasa?: string | null
          nome?: string
          ordem?: number
          portaria?: string | null
          predio?: string | null
          proprietario?: string | null
          proprietario_telefone?: string | null
          senha_master?: string | null
          senha_padrao?: string | null
          senha_usuario?: string | null
          texto_automatico?: string | null
          texto_liberado?: string | null
          tipo_cama?: string | null
          updated_at?: string
          wifi?: string | null
        }
        Relationships: []
      }
      integracao_tokens: {
        Row: {
          atualizado_em: string
          expira_em: string
          servico: string
          token: string
        }
        Insert: {
          atualizado_em?: string
          expira_em: string
          servico: string
          token: string
        }
        Update: {
          atualizado_em?: string
          expira_em?: string
          servico?: string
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
      vistorias: {
        Row: {
          acomodacao_id: string
          avarias: Json
          categoria: string
          created_at: string
          created_by: string | null
          data: string
          equipe: string | null
          finalizada: boolean
          finalizada_em: string | null
          hora: string | null
          id: string
          itens: Json
          observacoes: string | null
          resultado: string | null
          supervisor: string | null
          tipo: string
          updated_at: string
        }
        Insert: {
          acomodacao_id: string
          avarias?: Json
          categoria?: string
          created_at?: string
          created_by?: string | null
          data?: string
          equipe?: string | null
          finalizada?: boolean
          finalizada_em?: string | null
          hora?: string | null
          id?: string
          itens?: Json
          observacoes?: string | null
          resultado?: string | null
          supervisor?: string | null
          tipo?: string
          updated_at?: string
        }
        Update: {
          acomodacao_id?: string
          avarias?: Json
          categoria?: string
          created_at?: string
          created_by?: string | null
          data?: string
          equipe?: string | null
          finalizada?: boolean
          finalizada_em?: string | null
          hora?: string | null
          id?: string
          itens?: Json
          observacoes?: string | null
          resultado?: string | null
          supervisor?: string | null
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vistorias_acomodacao_id_fkey"
            columns: ["acomodacao_id"]
            isOneToOne: false
            referencedRelation: "acomodacoes"
            referencedColumns: ["id"]
          },
        ]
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
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
