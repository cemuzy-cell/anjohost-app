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
      anuncios: {
        Row: {
          area: number | null
          ativo: boolean
          bairro: string
          banheiros: number | null
          caracteristicas: string | null
          cidade: string
          condicao: string
          condominio: number | null
          contato_whatsapp: string | null
          created_at: string
          created_by: string | null
          descricao: string | null
          endereco: string | null
          estado: string
          fotos: string[]
          id: string
          iptu: number | null
          link: string
          modalidade: string
          quartos: number | null
          rendimento_mensal: number | null
          suites: number | null
          tipo_imovel: string
          titulo: string
          vagas: number | null
          valor: number | null
          valores_mensais: number[]
          videos: string[]
        }
        Insert: {
          area?: number | null
          ativo?: boolean
          bairro: string
          banheiros?: number | null
          caracteristicas?: string | null
          cidade?: string
          condicao?: string
          condominio?: number | null
          contato_whatsapp?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          endereco?: string | null
          estado?: string
          fotos?: string[]
          id?: string
          iptu?: number | null
          link: string
          modalidade?: string
          quartos?: number | null
          rendimento_mensal?: number | null
          suites?: number | null
          tipo_imovel?: string
          titulo: string
          vagas?: number | null
          valor?: number | null
          valores_mensais?: number[]
          videos?: string[]
        }
        Update: {
          area?: number | null
          ativo?: boolean
          bairro?: string
          banheiros?: number | null
          caracteristicas?: string | null
          cidade?: string
          condicao?: string
          condominio?: number | null
          contato_whatsapp?: string | null
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          endereco?: string | null
          estado?: string
          fotos?: string[]
          id?: string
          iptu?: number | null
          link?: string
          modalidade?: string
          quartos?: number | null
          rendimento_mensal?: number | null
          suites?: number | null
          tipo_imovel?: string
          titulo?: string
          vagas?: number | null
          valor?: number | null
          valores_mensais?: number[]
          videos?: string[]
        }
        Relationships: []
      }
      lead_tarefas: {
        Row: {
          concluida: boolean
          created_at: string
          created_by: string | null
          data_hora: string
          id: string
          lead_id: string
          titulo: string
        }
        Insert: {
          concluida?: boolean
          created_at?: string
          created_by?: string | null
          data_hora: string
          id?: string
          lead_id: string
          titulo: string
        }
        Update: {
          concluida?: boolean
          created_at?: string
          created_by?: string | null
          data_hora?: string
          id?: string
          lead_id?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_tarefas_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          atendente_cadastro: string | null
          bairro: string
          calculadora_contato_id: string | null
          celular: string
          concluido_em: string | null
          created_at: string
          created_by: string | null
          email: string | null
          endereco_completo: string | null
          etapa: Database["public"]["Enums"]["lead_etapa"]
          id: string
          link_anuncio: string | null
          motivo_perda: string | null
          observacoes: string | null
          origem: string | null
          proprietario: string
          responsavel_id: string | null
          tipo: Database["public"]["Enums"]["lead_tipo"]
          updated_at: string
        }
        Insert: {
          atendente_cadastro?: string | null
          bairro: string
          calculadora_contato_id?: string | null
          celular: string
          concluido_em?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          endereco_completo?: string | null
          etapa?: Database["public"]["Enums"]["lead_etapa"]
          id?: string
          link_anuncio?: string | null
          motivo_perda?: string | null
          observacoes?: string | null
          origem?: string | null
          proprietario: string
          responsavel_id?: string | null
          tipo?: Database["public"]["Enums"]["lead_tipo"]
          updated_at?: string
        }
        Update: {
          atendente_cadastro?: string | null
          bairro?: string
          calculadora_contato_id?: string | null
          celular?: string
          concluido_em?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          endereco_completo?: string | null
          etapa?: Database["public"]["Enums"]["lead_etapa"]
          id?: string
          link_anuncio?: string | null
          motivo_perda?: string | null
          observacoes?: string | null
          origem?: string | null
          proprietario?: string
          responsavel_id?: string | null
          tipo?: Database["public"]["Enums"]["lead_tipo"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          id: string
          nome: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          id: string
          nome?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          nome?: string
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
      can_manage_leads: { Args: { _user_id: string }; Returns: boolean }
      crm_leads_por_telefone: {
        Args: { _telefone: string }
        Returns: {
          atualizado_em: string
          criado_em: string
          etapa: Database["public"]["Enums"]["lead_etapa"]
          id: string
          origem: string
          proprietario: string
          responsavel: string
          tipo: Database["public"]["Enums"]["lead_tipo"]
        }[]
      }
      crm_registrar_lead_externo: {
        Args: {
          _atendente: string
          _bairro: string
          _email: string
          _nome: string
          _observacoes: string
          _origem: string
          _telefone: string
          _tipo: Database["public"]["Enums"]["lead_tipo"]
        }
        Returns: {
          criado: boolean
          id: string
        }[]
      }
      get_anuncio_modalidade: { Args: { _id: string }; Returns: string }
      get_anuncio_publico: {
        Args: { _id: string }
        Returns: {
          area: number
          bairro: string
          banheiros: number
          caracteristicas: string
          condominio: number
          contato_whatsapp: string
          descricao: string
          endereco: string
          fotos: string[]
          id: string
          iptu: number
          link: string
          quartos: number
          rendimento_mensal: number
          suites: number
          tipo_imovel: string
          titulo: string
          vagas: number
          valor: number
        }[]
      }
      get_anuncio_video_paths: {
        Args: never
        Returns: {
          path: string
        }[]
      }
      get_anuncio_videos: {
        Args: { _id: string }
        Returns: {
          videos: string[]
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_team: { Args: { _user_id: string }; Returns: boolean }
      lead_phone_key: { Args: { _telefone: string }; Returns: string }
      list_anuncios_precos_mensais: {
        Args: { _id?: string }
        Returns: {
          id: string
          modalidade: string
          valores_mensais: number[]
        }[]
      }
      list_anuncios_publicos: {
        Args: never
        Returns: {
          area: number
          bairro: string
          capa: string
          cidade: string
          condicao: string
          estado: string
          id: string
          modalidade: string
          quartos: number
          rendimento_mensal: number
          tipo_imovel: string
          titulo: string
          valor: number
        }[]
      }
      list_team_names: {
        Args: never
        Returns: {
          id: string
          nome: string
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "equipe" | "supervisor"
      lead_etapa: "novo" | "em_contato" | "negociacao" | "concluido" | "perdido"
      lead_tipo: "captacao_temporada" | "captacao_venda" | "anuncio_venda"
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
      app_role: ["admin", "equipe", "supervisor"],
      lead_etapa: ["novo", "em_contato", "negociacao", "concluido", "perdido"],
      lead_tipo: ["captacao_temporada", "captacao_venda", "anuncio_venda"],
    },
  },
} as const
