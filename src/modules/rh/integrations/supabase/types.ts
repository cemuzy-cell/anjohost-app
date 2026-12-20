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
      benefits: {
        Row: {
          alelo: number
          created_at: string
          id: string
          month: string
          note: string | null
          record_id: string
          vt: number
        }
        Insert: {
          alelo?: number
          created_at?: string
          id?: string
          month: string
          note?: string | null
          record_id: string
          vt?: number
        }
        Update: {
          alelo?: number
          created_at?: string
          id?: string
          month?: string
          note?: string | null
          record_id?: string
          vt?: number
        }
        Relationships: [
          {
            foreignKeyName: "benefits_record_id_fkey"
            columns: ["record_id"]
            isOneToOne: false
            referencedRelation: "employee_records"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_records: {
        Row: {
          account: string | null
          account_type: string | null
          admission_date: string | null
          agency: string | null
          bank: string | null
          birth_date: string | null
          cargo: string | null
          cep: string | null
          city: string | null
          complement: string | null
          cpf: string | null
          dependents: Json
          district: string | null
          full_name: string
          id: string
          jornada_dias: string | null
          jornada_entrada: string | null
          jornada_saida: string | null
          jornada_saida_intervalo: string | null
          jornada_volta_intervalo: string | null
          number: string | null
          phone: string | null
          pix: string | null
          rg: string | null
          salary: number | null
          situacao: string
          state: string | null
          street: string | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          account?: string | null
          account_type?: string | null
          admission_date?: string | null
          agency?: string | null
          bank?: string | null
          birth_date?: string | null
          cargo?: string | null
          cep?: string | null
          city?: string | null
          complement?: string | null
          cpf?: string | null
          dependents?: Json
          district?: string | null
          full_name?: string
          id?: string
          jornada_dias?: string | null
          jornada_entrada?: string | null
          jornada_saida?: string | null
          jornada_saida_intervalo?: string | null
          jornada_volta_intervalo?: string | null
          number?: string | null
          phone?: string | null
          pix?: string | null
          rg?: string | null
          salary?: number | null
          situacao?: string
          state?: string | null
          street?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          account?: string | null
          account_type?: string | null
          admission_date?: string | null
          agency?: string | null
          bank?: string | null
          birth_date?: string | null
          cargo?: string | null
          cep?: string | null
          city?: string | null
          complement?: string | null
          cpf?: string | null
          dependents?: Json
          district?: string | null
          full_name?: string
          id?: string
          jornada_dias?: string | null
          jornada_entrada?: string | null
          jornada_saida?: string | null
          jornada_saida_intervalo?: string | null
          jornada_volta_intervalo?: string | null
          number?: string | null
          phone?: string | null
          pix?: string | null
          rg?: string | null
          salary?: number | null
          situacao?: string
          state?: string | null
          street?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_records_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      partnerships: {
        Row: {
          category: string | null
          contact: string | null
          created_at: string
          description: string | null
          discount: string | null
          id: string
          name: string
        }
        Insert: {
          category?: string | null
          contact?: string | null
          created_at?: string
          description?: string | null
          discount?: string | null
          id?: string
          name: string
        }
        Update: {
          category?: string | null
          contact?: string | null
          created_at?: string
          description?: string | null
          discount?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      payslips: {
        Row: {
          created_at: string
          file_path: string
          id: string
          month: string
          record_id: string
        }
        Insert: {
          created_at?: string
          file_path: string
          id?: string
          month: string
          record_id: string
        }
        Update: {
          created_at?: string
          file_path?: string
          id?: string
          month?: string
          record_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payslips_record_id_fkey"
            columns: ["record_id"]
            isOneToOne: false
            referencedRelation: "employee_records"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          cargo: string | null
          created_at: string
          email: string | null
          face_photo_path: string | null
          full_name: string
          id: string
          manager_id: string | null
        }
        Insert: {
          cargo?: string | null
          created_at?: string
          email?: string | null
          face_photo_path?: string | null
          full_name?: string
          id: string
          manager_id?: string | null
        }
        Update: {
          cargo?: string | null
          created_at?: string
          email?: string | null
          face_photo_path?: string | null
          full_name?: string
          id?: string
          manager_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      time_entries: {
        Row: {
          created_at: string
          distance_m: number | null
          entry_type: string
          face_confidence: number | null
          face_match: boolean | null
          id: string
          latitude: number | null
          location_id: string | null
          longitude: number | null
          note: string | null
          photo_path: string | null
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          distance_m?: number | null
          entry_type: string
          face_confidence?: number | null
          face_match?: boolean | null
          id?: string
          latitude?: number | null
          location_id?: string | null
          longitude?: number | null
          note?: string | null
          photo_path?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          distance_m?: number | null
          entry_type?: string
          face_confidence?: number | null
          face_match?: boolean | null
          id?: string
          latitude?: number | null
          location_id?: string | null
          longitude?: number | null
          note?: string | null
          photo_path?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_entries_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "work_locations"
            referencedColumns: ["id"]
          },
        ]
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
      work_locations: {
        Row: {
          address: string | null
          created_at: string
          id: string
          latitude: number
          longitude: number
          name: string
          radius_m: number
        }
        Insert: {
          address?: string | null
          created_at?: string
          id?: string
          latitude: number
          longitude: number
          name: string
          radius_m?: number
        }
        Update: {
          address?: string | null
          created_at?: string
          id?: string
          latitude?: number
          longitude?: number
          name?: string
          radius_m?: number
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
      is_manager_of: {
        Args: { _employee: string; _manager: string }
        Returns: boolean
      }
      is_staff: { Args: { _u: string }; Returns: boolean }
      owns_record: { Args: { _rec: string; _u: string }; Returns: boolean }
    }
    Enums: {
      app_role: "rh" | "gestor" | "funcionario" | "master"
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
      app_role: ["rh", "gestor", "funcionario", "master"],
    },
  },
} as const
