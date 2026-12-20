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
      apartment_prices: {
        Row: {
          apartment_id: string
          price: number
          updated_at: string
        }
        Insert: {
          apartment_id: string
          price: number
          updated_at?: string
        }
        Update: {
          apartment_id?: string
          price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "apartment_prices_apartment_id_fkey"
            columns: ["apartment_id"]
            isOneToOne: true
            referencedRelation: "apartments"
            referencedColumns: ["id"]
          },
        ]
      }
      apartments: {
        Row: {
          access_info: string | null
          address: string | null
          bathrooms: number
          bedrooms: number
          company_id: string | null
          created_at: string
          guesty_listing_id: string | null
          ical_url: string | null
          id: string
          last_sync_at: string | null
          last_sync_status: string | null
          name: string
          neighborhood: string | null
          notes: string | null
          photo_path: string | null
          size: Database["public"]["Enums"]["apt_size"]
          stays_listing_id: string | null
          wifi: string | null
          with_laundry: boolean
        }
        Insert: {
          access_info?: string | null
          address?: string | null
          bathrooms?: number
          bedrooms?: number
          company_id?: string | null
          created_at?: string
          guesty_listing_id?: string | null
          ical_url?: string | null
          id?: string
          last_sync_at?: string | null
          last_sync_status?: string | null
          name: string
          neighborhood?: string | null
          notes?: string | null
          photo_path?: string | null
          size?: Database["public"]["Enums"]["apt_size"]
          stays_listing_id?: string | null
          wifi?: string | null
          with_laundry?: boolean
        }
        Update: {
          access_info?: string | null
          address?: string | null
          bathrooms?: number
          bedrooms?: number
          company_id?: string | null
          created_at?: string
          guesty_listing_id?: string | null
          ical_url?: string | null
          id?: string
          last_sync_at?: string | null
          last_sync_status?: string | null
          name?: string
          neighborhood?: string | null
          notes?: string | null
          photo_path?: string | null
          size?: Database["public"]["Enums"]["apt_size"]
          stays_listing_id?: string | null
          wifi?: string | null
          with_laundry?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "apartments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          checklist: Json
          cleaner_perms: Json
          id: number
          updated_at: string
        }
        Insert: {
          checklist?: Json
          cleaner_perms?: Json
          id?: number
          updated_at?: string
        }
        Update: {
          checklist?: Json
          cleaner_perms?: Json
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          changed: string[] | null
          created_at: string
          id: number
          label: string | null
          record_id: string | null
          table_name: string
          user_id: string | null
        }
        Insert: {
          action: string
          changed?: string[] | null
          created_at?: string
          id?: number
          label?: string | null
          record_id?: string | null
          table_name: string
          user_id?: string | null
        }
        Update: {
          action?: string
          changed?: string[] | null
          created_at?: string
          id?: number
          label?: string | null
          record_id?: string | null
          table_name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      cleaner_clearance: {
        Row: {
          cleared_at: string
          cleared_by: string | null
          source: string
          user_id: string
        }
        Insert: {
          cleared_at?: string
          cleared_by?: string | null
          source: string
          user_id: string
        }
        Update: {
          cleared_at?: string
          cleared_by?: string | null
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      cleaner_contracts: {
        Row: {
          address: string | null
          company_govbr_detected: boolean | null
          company_signed_at: string | null
          company_signed_by: string | null
          company_signed_path: string | null
          cpf: string | null
          email: string | null
          full_name: string | null
          govbr_detected: boolean | null
          mei_cnpj: string | null
          phone: string | null
          signed_at: string | null
          signed_path: string | null
          tax_type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          address?: string | null
          company_govbr_detected?: boolean | null
          company_signed_at?: string | null
          company_signed_by?: string | null
          company_signed_path?: string | null
          cpf?: string | null
          email?: string | null
          full_name?: string | null
          govbr_detected?: boolean | null
          mei_cnpj?: string | null
          phone?: string | null
          signed_at?: string | null
          signed_path?: string | null
          tax_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string | null
          company_govbr_detected?: boolean | null
          company_signed_at?: string | null
          company_signed_by?: string | null
          company_signed_path?: string | null
          cpf?: string | null
          email?: string | null
          full_name?: string | null
          govbr_detected?: boolean | null
          mei_cnpj?: string | null
          phone?: string | null
          signed_at?: string | null
          signed_path?: string | null
          tax_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      cleaner_course_exemptions: {
        Row: {
          created_at: string
          created_by: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaner_course_exemptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_media: {
        Row: {
          cleaning_id: string
          created_at: string
          id: string
          media_type: string
          path: string
          phase: string
          uploaded_by: string | null
        }
        Insert: {
          cleaning_id: string
          created_at?: string
          id?: string
          media_type: string
          path: string
          phase: string
          uploaded_by?: string | null
        }
        Update: {
          cleaning_id?: string
          created_at?: string
          id?: string
          media_type?: string
          path?: string
          phase?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_media_cleaning_id_fkey"
            columns: ["cleaning_id"]
            isOneToOne: false
            referencedRelation: "cleanings"
            referencedColumns: ["id"]
          },
        ]
      }
      cleanings: {
        Row: {
          apartment_id: string
          checklist: Json
          cleaner_id: string | null
          cleaner_pay: number
          cleaning_type: string
          completed_at: string | null
          created_at: string
          external_uid: string | null
          extras: Json
          id: string
          notes: string | null
          price: number
          scheduled_date: string
          scheduled_time: string | null
          sheet_dirty: boolean
          sheet_key: string | null
          source: string | null
          status: Database["public"]["Enums"]["cleaning_status"]
        }
        Insert: {
          apartment_id: string
          checklist?: Json
          cleaner_id?: string | null
          cleaner_pay?: number
          cleaning_type?: string
          completed_at?: string | null
          created_at?: string
          external_uid?: string | null
          extras?: Json
          id?: string
          notes?: string | null
          price?: number
          scheduled_date: string
          scheduled_time?: string | null
          sheet_dirty?: boolean
          sheet_key?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["cleaning_status"]
        }
        Update: {
          apartment_id?: string
          checklist?: Json
          cleaner_id?: string | null
          cleaner_pay?: number
          cleaning_type?: string
          completed_at?: string | null
          created_at?: string
          external_uid?: string | null
          extras?: Json
          id?: string
          notes?: string | null
          price?: number
          scheduled_date?: string
          scheduled_time?: string | null
          sheet_dirty?: boolean
          sheet_key?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["cleaning_status"]
        }
        Relationships: [
          {
            foreignKeyName: "cleanings_apartment_id_fkey"
            columns: ["apartment_id"]
            isOneToOne: false
            referencedRelation: "apartments"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          contact_name: string | null
          created_at: string
          email: string | null
          id: string
          is_aahost_cleaning_client: boolean
          name: string
          phone: string | null
          sheet_tab: string | null
        }
        Insert: {
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_aahost_cleaning_client?: boolean
          name: string
          phone?: string | null
          sheet_tab?: string | null
        }
        Update: {
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_aahost_cleaning_client?: boolean
          name?: string
          phone?: string | null
          sheet_tab?: string | null
        }
        Relationships: []
      }
      company_integrations: {
        Row: {
          company_id: string
          guesty_client_id: string | null
          guesty_client_secret: string | null
          provider: string
          stays_client_id: string | null
          stays_client_secret: string | null
          stays_domain: string | null
          updated_at: string
        }
        Insert: {
          company_id: string
          guesty_client_id?: string | null
          guesty_client_secret?: string | null
          provider?: string
          stays_client_id?: string | null
          stays_client_secret?: string | null
          stays_domain?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          guesty_client_id?: string | null
          guesty_client_secret?: string | null
          provider?: string
          stays_client_id?: string | null
          stays_client_secret?: string | null
          stays_domain?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_integrations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_team: {
        Row: {
          company_id: string
          user_id: string
        }
        Insert: {
          company_id: string
          user_id: string
        }
        Update: {
          company_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_team_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_team_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_template: {
        Row: {
          body: string
          id: number
          updated_at: string
        }
        Insert: {
          body?: string
          id?: number
          updated_at?: string
        }
        Update: {
          body?: string
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
      course_attempts: {
        Row: {
          course_id: string
          created_at: string
          id: string
          passed: boolean
          score: number
          user_id: string
        }
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          passed: boolean
          score: number
          user_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          passed?: boolean
          score?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_attempts_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_materials: {
        Row: {
          body: string | null
          course_id: string
          created_at: string
          id: string
          kind: string
          path: string | null
          position: number
          title: string
          url: string | null
        }
        Insert: {
          body?: string | null
          course_id: string
          created_at?: string
          id?: string
          kind: string
          path?: string | null
          position?: number
          title: string
          url?: string | null
        }
        Update: {
          body?: string | null
          course_id?: string
          created_at?: string
          id?: string
          kind?: string
          path?: string | null
          position?: number
          title?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_materials_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_question_keys: {
        Row: {
          correct_index: number
          question_id: string
        }
        Insert: {
          correct_index?: number
          question_id: string
        }
        Update: {
          correct_index?: number
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_question_keys_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: true
            referencedRelation: "course_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      course_questions: {
        Row: {
          course_id: string
          created_at: string
          id: string
          options: Json
          position: number
          question: string
        }
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          options?: Json
          position?: number
          question: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          options?: Json
          position?: number
          question?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_questions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          created_at: string
          description: string | null
          id: string
          pass_score: number
          position: number
          published: boolean
          title: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          pass_score?: number
          position?: number
          published?: boolean
          title: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          pass_score?: number
          position?: number
          published?: boolean
          title?: string
        }
        Relationships: []
      }
      guesty_tokens: {
        Row: {
          access_token: string
          company_id: string
          expires_at: string
        }
        Insert: {
          access_token: string
          company_id: string
          expires_at: string
        }
        Update: {
          access_token?: string
          company_id?: string
          expires_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guesty_tokens_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      linen_rentals: {
        Row: {
          apartment_id: string | null
          company_id: string | null
          created_at: string
          end_date: string | null
          id: string
          item: string
          quantity: number
          start_date: string
          status: string
          unit_price: number
        }
        Insert: {
          apartment_id?: string | null
          company_id?: string | null
          created_at?: string
          end_date?: string | null
          id?: string
          item: string
          quantity?: number
          start_date?: string
          status?: string
          unit_price?: number
        }
        Update: {
          apartment_id?: string | null
          company_id?: string | null
          created_at?: string
          end_date?: string | null
          id?: string
          item?: string
          quantity?: number
          start_date?: string
          status?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "linen_rentals_apartment_id_fkey"
            columns: ["apartment_id"]
            isOneToOne: false
            referencedRelation: "apartments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "linen_rentals_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_media: {
        Row: {
          created_at: string
          id: string
          media_type: string
          path: string
          phase: string
          ticket_id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          media_type: string
          path: string
          phase?: string
          ticket_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          media_type?: string
          path?: string
          phase?: string
          ticket_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_media_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "maintenance_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_tickets: {
        Row: {
          apartment_id: string
          assigned_to: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          priority: string
          resolution: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          apartment_id: string
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          resolution?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          apartment_id?: string
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          resolution?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_tickets_apartment_id_fkey"
            columns: ["apartment_id"]
            isOneToOne: false
            referencedRelation: "apartments"
            referencedColumns: ["id"]
          },
        ]
      }
      observations: {
        Row: {
          apartment_id: string | null
          author_id: string
          author_name: string | null
          body: string
          cleaning_id: string | null
          created_at: string
          id: string
        }
        Insert: {
          apartment_id?: string | null
          author_id?: string
          author_name?: string | null
          body: string
          cleaning_id?: string | null
          created_at?: string
          id?: string
        }
        Update: {
          apartment_id?: string | null
          author_id?: string
          author_name?: string | null
          body?: string
          cleaning_id?: string | null
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "observations_apartment_id_fkey"
            columns: ["apartment_id"]
            isOneToOne: false
            referencedRelation: "apartments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "observations_cleaning_id_fkey"
            columns: ["cleaning_id"]
            isOneToOne: false
            referencedRelation: "cleanings"
            referencedColumns: ["id"]
          },
        ]
      }
      operating_costs: {
        Row: {
          amount: number
          category: string
          cost_date: string
          created_at: string
          created_by: string | null
          description: string
          id: string
        }
        Insert: {
          amount?: number
          category?: string
          cost_date?: string
          created_at?: string
          created_by?: string | null
          description: string
          id?: string
        }
        Update: {
          amount?: number
          category?: string
          cost_date?: string
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
        }
        Relationships: []
      }
      price_table: {
        Row: {
          cleaner_pay: number
          cleaning_type: string
          id: string
          price: number
          price_laundry: number
          size: Database["public"]["Enums"]["apt_size"]
        }
        Insert: {
          cleaner_pay?: number
          cleaning_type: string
          id?: string
          price?: number
          price_laundry?: number
          size: Database["public"]["Enums"]["apt_size"]
        }
        Update: {
          cleaner_pay?: number
          cleaning_type?: string
          id?: string
          price?: number
          price_laundry?: number
          size?: Database["public"]["Enums"]["apt_size"]
        }
        Relationships: []
      }
      professional_applications: {
        Row: {
          address: string | null
          availability: string | null
          company_name: string | null
          created_at: string
          document_number: string
          document_path: string | null
          email: string
          experience: string | null
          full_name: string
          id: string
          kind: string
          mei_cnpj: string | null
          person_type: string
          phone: string
          photo_path: string | null
          regions: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          services: string[]
          status: string
          tax_type: string | null
          user_id: string
        }
        Insert: {
          address?: string | null
          availability?: string | null
          company_name?: string | null
          created_at?: string
          document_number: string
          document_path?: string | null
          email: string
          experience?: string | null
          full_name: string
          id?: string
          kind: string
          mei_cnpj?: string | null
          person_type?: string
          phone: string
          photo_path?: string | null
          regions?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          services?: string[]
          status?: string
          tax_type?: string | null
          user_id: string
        }
        Update: {
          address?: string | null
          availability?: string | null
          company_name?: string | null
          created_at?: string
          document_number?: string
          document_path?: string | null
          email?: string
          experience?: string | null
          full_name?: string
          id?: string
          kind?: string
          mei_cnpj?: string | null
          person_type?: string
          phone?: string
          photo_path?: string | null
          regions?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          services?: string[]
          status?: string
          tax_type?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          company_id: string | null
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          phone?: string | null
        }
        Update: {
          company_id?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      reservations: {
        Row: {
          apartment_id: string
          check_in: string
          check_in_time: string | null
          check_out: string
          check_out_time: string | null
          external_uid: string
          guest_name: string | null
          guests: number | null
          id: string
          source: string
          status: string | null
          updated_at: string
        }
        Insert: {
          apartment_id: string
          check_in: string
          check_in_time?: string | null
          check_out: string
          check_out_time?: string | null
          external_uid: string
          guest_name?: string | null
          guests?: number | null
          id?: string
          source?: string
          status?: string | null
          updated_at?: string
        }
        Update: {
          apartment_id?: string
          check_in?: string
          check_in_time?: string | null
          check_out?: string
          check_out_time?: string | null
          external_uid?: string
          guest_name?: string | null
          guests?: number | null
          id?: string
          source?: string
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservations_apartment_id_fkey"
            columns: ["apartment_id"]
            isOneToOne: false
            referencedRelation: "apartments"
            referencedColumns: ["id"]
          },
        ]
      }
      sheet_sync: {
        Row: {
          id: number
          last_status: string | null
          last_sync_at: string | null
          month: string | null
          spreadsheet_id: string | null
          title: string | null
          updated_at: string
        }
        Insert: {
          id?: number
          last_status?: string | null
          last_sync_at?: string | null
          month?: string | null
          spreadsheet_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          id?: number
          last_status?: string | null
          last_sync_at?: string | null
          month?: string | null
          spreadsheet_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      sync_config: {
        Row: {
          id: number
          token: string
        }
        Insert: {
          id?: number
          token?: string
        }
        Update: {
          id?: number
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
      assign_company_cleaning: {
        Args: { _cleaner?: string; _cleaning: string }
        Returns: undefined
      }
      can_access_media: {
        Args: { _name: string; _write: boolean }
        Returns: boolean
      }
      can_read_team_member: { Args: { _user: string }; Returns: boolean }
      can_see_apartment: { Args: { _apt: string }; Returns: boolean }
      can_see_cleaning: { Args: { _cleaning: string }; Returns: boolean }
      can_see_course: { Args: { _c: string }; Returns: boolean }
      can_see_ticket: { Args: { _t: string }; Returns: boolean }
      cleaning_types: { Args: never; Returns: string[] }
      client_update_apartment_sync: {
        Args: { _apt: string; _guesty: string; _ical: string; _stays: string }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_company_operator: { Args: { _company: string }; Returns: boolean }
      my_company_id: { Args: never; Returns: string }
      refresh_cleaner_clearance: { Args: { _uid: string }; Returns: boolean }
      request_cleaning: {
        Args: {
          _apt: string
          _date: string
          _notes: string
          _time: string
          _type: string
        }
        Returns: string
      }
      reset_cleaner_contract: { Args: { _uid: string }; Returns: undefined }
      review_professional: {
        Args: { _app: string; _approve: boolean }
        Returns: undefined
      }
      set_cleaner_clearance: {
        Args: { _cleared: boolean; _uid: string }
        Returns: undefined
      }
      submit_course_quiz: {
        Args: { _answers: Json; _course: string }
        Returns: Json
      }
    }
    Enums: {
      app_role:
        | "supervisor"
        | "cleaner"
        | "client"
        | "master"
        | "maintenance"
        | "operator"
      apt_size: "studio" | "1q" | "2q" | "3q" | "4q"
      cleaning_status:
        | "agendada"
        | "em_andamento"
        | "concluida"
        | "cancelada"
        | "solicitada"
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
      app_role: [
        "supervisor",
        "cleaner",
        "client",
        "master",
        "maintenance",
        "operator",
      ],
      apt_size: ["studio", "1q", "2q", "3q", "4q"],
      cleaning_status: [
        "agendada",
        "em_andamento",
        "concluida",
        "cancelada",
        "solicitada",
      ],
    },
  },
} as const
