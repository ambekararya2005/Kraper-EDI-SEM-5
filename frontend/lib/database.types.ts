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
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      conferences: {
        Row: {
          acronym: string | null
          created_at: string
          dates_text: string | null
          deadline_text: string | null
          description: string | null
          domain: string | null
          ends_on: string | null
          external_id: string | null
          fetched_at: string
          h_index: number | null
          id: string
          impact_factor: number | null
          is_indexed_scopus: boolean | null
          location: string | null
          name: string
          ranking: string | null
          raw: Json
          source: string
          starts_on: string | null
          submission_deadline: string | null
          updated_at: string
          website: string | null
        }
        Insert: {
          acronym?: string | null
          created_at?: string
          dates_text?: string | null
          deadline_text?: string | null
          description?: string | null
          domain?: string | null
          ends_on?: string | null
          external_id?: string | null
          fetched_at?: string
          h_index?: number | null
          id?: string
          impact_factor?: number | null
          is_indexed_scopus?: boolean | null
          location?: string | null
          name: string
          ranking?: string | null
          raw?: Json
          source?: string
          starts_on?: string | null
          submission_deadline?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          acronym?: string | null
          created_at?: string
          dates_text?: string | null
          deadline_text?: string | null
          description?: string | null
          domain?: string | null
          ends_on?: string | null
          external_id?: string | null
          fetched_at?: string
          h_index?: number | null
          id?: string
          impact_factor?: number | null
          is_indexed_scopus?: boolean | null
          location?: string | null
          name?: string
          ranking?: string | null
          raw?: Json
          source?: string
          starts_on?: string | null
          submission_deadline?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      generation_events: {
        Row: {
          completion_tokens: number | null
          created_at: string
          duration_ms: number | null
          error_message: string | null
          id: string
          kind: Database["public"]["Enums"]["generation_kind"]
          model: string | null
          paper_id: string | null
          prompt_tokens: number | null
          provider: string | null
          section_key: string | null
          success: boolean
          total_tokens: number | null
          user_id: string
        }
        Insert: {
          completion_tokens?: number | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          kind: Database["public"]["Enums"]["generation_kind"]
          model?: string | null
          paper_id?: string | null
          prompt_tokens?: number | null
          provider?: string | null
          section_key?: string | null
          success?: boolean
          total_tokens?: number | null
          user_id: string
        }
        Update: {
          completion_tokens?: number | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["generation_kind"]
          model?: string | null
          paper_id?: string | null
          prompt_tokens?: number | null
          provider?: string | null
          section_key?: string | null
          success?: boolean
          total_tokens?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "generation_events_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generation_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generation_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_dashboard"
            referencedColumns: ["user_id"]
          },
        ]
      }
      paper_assets: {
        Row: {
          caption: string | null
          created_at: string
          display_order: number
          file_name: string
          id: string
          label: string | null
          mime_type: string | null
          paper_id: string
          section_id: string | null
          size_bytes: number | null
          storage_path: string
          updated_at: string
        }
        Insert: {
          caption?: string | null
          created_at?: string
          display_order?: number
          file_name: string
          id?: string
          label?: string | null
          mime_type?: string | null
          paper_id: string
          section_id?: string | null
          size_bytes?: number | null
          storage_path: string
          updated_at?: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          display_order?: number
          file_name?: string
          id?: string
          label?: string | null
          mime_type?: string | null
          paper_id?: string
          section_id?: string | null
          size_bytes?: number | null
          storage_path?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "paper_assets_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_assets_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "paper_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      paper_authors: {
        Row: {
          created_at: string
          department: string | null
          email: string | null
          id: string
          institution: string | null
          is_corresponding: boolean
          name: string
          orcid: string | null
          paper_id: string
          position: number
        }
        Insert: {
          created_at?: string
          department?: string | null
          email?: string | null
          id?: string
          institution?: string | null
          is_corresponding?: boolean
          name: string
          orcid?: string | null
          paper_id: string
          position: number
        }
        Update: {
          created_at?: string
          department?: string | null
          email?: string | null
          id?: string
          institution?: string | null
          is_corresponding?: boolean
          name?: string
          orcid?: string | null
          paper_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "paper_authors_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "papers"
            referencedColumns: ["id"]
          },
        ]
      }
      paper_references: {
        Row: {
          authors: string | null
          created_at: string
          doi: string | null
          id: string
          is_verified: boolean
          paper_id: string
          position: number
          raw_citation: string
          source: Database["public"]["Enums"]["reference_source"]
          title: string | null
          updated_at: string
          url: string | null
          venue: string | null
          verification_note: string | null
          verified_at: string | null
          year: number | null
        }
        Insert: {
          authors?: string | null
          created_at?: string
          doi?: string | null
          id?: string
          is_verified?: boolean
          paper_id: string
          position: number
          raw_citation: string
          source?: Database["public"]["Enums"]["reference_source"]
          title?: string | null
          updated_at?: string
          url?: string | null
          venue?: string | null
          verification_note?: string | null
          verified_at?: string | null
          year?: number | null
        }
        Update: {
          authors?: string | null
          created_at?: string
          doi?: string | null
          id?: string
          is_verified?: boolean
          paper_id?: string
          position?: number
          raw_citation?: string
          source?: Database["public"]["Enums"]["reference_source"]
          title?: string | null
          updated_at?: string
          url?: string | null
          venue?: string | null
          verification_note?: string | null
          verified_at?: string | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "paper_references_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "papers"
            referencedColumns: ["id"]
          },
        ]
      }
      paper_sections: {
        Row: {
          content: string | null
          created_at: string
          current_version: number
          display_order: number
          generated_by_model: string | null
          generated_by_provider: string | null
          generation_error: string | null
          heading: string
          id: string
          latex_content: string | null
          paper_id: string
          section_key: string
          status: Database["public"]["Enums"]["section_status"]
          tokens_used: number | null
          updated_at: string
          word_count: number | null
        }
        Insert: {
          content?: string | null
          created_at?: string
          current_version?: number
          display_order: number
          generated_by_model?: string | null
          generated_by_provider?: string | null
          generation_error?: string | null
          heading: string
          id?: string
          latex_content?: string | null
          paper_id: string
          section_key: string
          status?: Database["public"]["Enums"]["section_status"]
          tokens_used?: number | null
          updated_at?: string
          word_count?: number | null
        }
        Update: {
          content?: string | null
          created_at?: string
          current_version?: number
          display_order?: number
          generated_by_model?: string | null
          generated_by_provider?: string | null
          generation_error?: string | null
          heading?: string
          id?: string
          latex_content?: string | null
          paper_id?: string
          section_key?: string
          status?: Database["public"]["Enums"]["section_status"]
          tokens_used?: number | null
          updated_at?: string
          word_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "paper_sections_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "papers"
            referencedColumns: ["id"]
          },
        ]
      }
      paper_versions: {
        Row: {
          content: string | null
          created_at: string
          created_by: string | null
          id: string
          paper_id: string
          section_id: string | null
          snapshot: Json | null
          source: Database["public"]["Enums"]["version_source"]
          version_number: number
        }
        Insert: {
          content?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          paper_id: string
          section_id?: string | null
          snapshot?: Json | null
          source?: Database["public"]["Enums"]["version_source"]
          version_number: number
        }
        Update: {
          content?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          paper_id?: string
          section_id?: string | null
          snapshot?: Json | null
          source?: Database["public"]["Enums"]["version_source"]
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "paper_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_dashboard"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "paper_versions_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paper_versions_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "paper_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      papers: {
        Row: {
          abstract: string | null
          created_at: string
          domain: string | null
          formatting_mode: Database["public"]["Enums"]["formatting_mode"]
          generation_metadata: Json
          id: string
          keywords: string[]
          last_generated_at: string | null
          questionnaire_id: string | null
          research_topic: string | null
          status: Database["public"]["Enums"]["paper_status"]
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          abstract?: string | null
          created_at?: string
          domain?: string | null
          formatting_mode?: Database["public"]["Enums"]["formatting_mode"]
          generation_metadata?: Json
          id?: string
          keywords?: string[]
          last_generated_at?: string | null
          questionnaire_id?: string | null
          research_topic?: string | null
          status?: Database["public"]["Enums"]["paper_status"]
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          abstract?: string | null
          created_at?: string
          domain?: string | null
          formatting_mode?: Database["public"]["Enums"]["formatting_mode"]
          generation_metadata?: Json
          id?: string
          keywords?: string[]
          last_generated_at?: string | null
          questionnaire_id?: string | null
          research_topic?: string | null
          status?: Database["public"]["Enums"]["paper_status"]
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "papers_questionnaire_id_fkey"
            columns: ["questionnaire_id"]
            isOneToOne: false
            referencedRelation: "questionnaires"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "papers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "papers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_dashboard"
            referencedColumns: ["user_id"]
          },
        ]
      }
      plan_limits: {
        Row: {
          allows_docx_export: boolean
          allows_latex_export: boolean
          allows_pdf_export: boolean
          created_at: string
          label: string
          max_authors_per_paper: number
          max_saved_papers: number
          monthly_conference_searches: number
          monthly_paper_generations: number
          monthly_section_regenerations: number
          tier: Database["public"]["Enums"]["subscription_tier"]
        }
        Insert: {
          allows_docx_export?: boolean
          allows_latex_export?: boolean
          allows_pdf_export?: boolean
          created_at?: string
          label: string
          max_authors_per_paper: number
          max_saved_papers: number
          monthly_conference_searches: number
          monthly_paper_generations: number
          monthly_section_regenerations: number
          tier: Database["public"]["Enums"]["subscription_tier"]
        }
        Update: {
          allows_docx_export?: boolean
          allows_latex_export?: boolean
          allows_pdf_export?: boolean
          created_at?: string
          label?: string
          max_authors_per_paper?: number
          max_saved_papers?: number
          monthly_conference_searches?: number
          monthly_paper_generations?: number
          monthly_section_regenerations?: number
          tier?: Database["public"]["Enums"]["subscription_tier"]
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          department: string | null
          email: string
          full_name: string | null
          id: string
          institution: string | null
          onboarded_at: string | null
          orcid: string | null
          research_interests: string[]
          subscription_expires_at: string | null
          subscription_tier: Database["public"]["Enums"]["subscription_tier"]
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          department?: string | null
          email: string
          full_name?: string | null
          id: string
          institution?: string | null
          onboarded_at?: string | null
          orcid?: string | null
          research_interests?: string[]
          subscription_expires_at?: string | null
          subscription_tier?: Database["public"]["Enums"]["subscription_tier"]
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          department?: string | null
          email?: string
          full_name?: string | null
          id?: string
          institution?: string | null
          onboarded_at?: string | null
          orcid?: string | null
          research_interests?: string[]
          subscription_expires_at?: string | null
          subscription_tier?: Database["public"]["Enums"]["subscription_tier"]
          updated_at?: string
        }
        Relationships: []
      }
      questionnaires: {
        Row: {
          answers: Json
          authors: Json
          created_at: string
          current_phase: number
          domain: string | null
          id: string
          is_complete: boolean
          research_topic: string | null
          title: string | null
          total_phases: number
          updated_at: string
          user_id: string
        }
        Insert: {
          answers?: Json
          authors?: Json
          created_at?: string
          current_phase?: number
          domain?: string | null
          id?: string
          is_complete?: boolean
          research_topic?: string | null
          title?: string | null
          total_phases?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          answers?: Json
          authors?: Json
          created_at?: string
          current_phase?: number
          domain?: string | null
          id?: string
          is_complete?: boolean
          research_topic?: string | null
          title?: string | null
          total_phases?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "questionnaires_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questionnaires_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_dashboard"
            referencedColumns: ["user_id"]
          },
        ]
      }
      saved_conferences: {
        Row: {
          conference_id: string
          created_at: string
          decision_at: string | null
          id: string
          notes: string | null
          paper_id: string | null
          status: Database["public"]["Enums"]["submission_status"]
          submitted_at: string | null
          target_deadline: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          conference_id: string
          created_at?: string
          decision_at?: string | null
          id?: string
          notes?: string | null
          paper_id?: string | null
          status?: Database["public"]["Enums"]["submission_status"]
          submitted_at?: string | null
          target_deadline?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          conference_id?: string
          created_at?: string
          decision_at?: string | null
          id?: string
          notes?: string | null
          paper_id?: string | null
          status?: Database["public"]["Enums"]["submission_status"]
          submitted_at?: string | null
          target_deadline?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_conferences_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_conferences_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "upcoming_deadlines"
            referencedColumns: ["conference_id"]
          },
          {
            foreignKeyName: "saved_conferences_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_conferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_conferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_dashboard"
            referencedColumns: ["user_id"]
          },
        ]
      }
    }
    Views: {
      upcoming_deadlines: {
        Row: {
          acronym: string | null
          conference_id: string | null
          conference_name: string | null
          days_remaining: number | null
          deadline: string | null
          paper_id: string | null
          paper_title: string | null
          saved_conference_id: string | null
          status: Database["public"]["Enums"]["submission_status"] | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "saved_conferences_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_conferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_conferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_dashboard"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_dashboard: {
        Row: {
          draft_papers: number | null
          full_name: string | null
          last_activity_at: string | null
          monthly_paper_generations: number | null
          open_questionnaires: number | null
          papers_generated_this_month: number | null
          plan_label: string | null
          saved_conferences: number | null
          subscription_tier:
            | Database["public"]["Enums"]["subscription_tier"]
            | null
          total_papers: number | null
          user_id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      can_generate: {
        Args: { p_kind: Database["public"]["Enums"]["generation_kind"] }
        Returns: boolean
      }
      monthly_usage: {
        Args: { p_kind: Database["public"]["Enums"]["generation_kind"] }
        Returns: number
      }
      owns_paper: { Args: { p_paper_id: string }; Returns: boolean }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
    }
    Enums: {
      formatting_mode: "IEEE" | "SPRINGER" | "ACM" | "ELSEVIER"
      generation_kind:
        | "full_paper"
        | "section"
        | "conference_search"
        | "idea_analysis"
        | "reference_lookup"
      paper_status:
        | "draft"
        | "generating"
        | "generated"
        | "editing"
        | "submitted"
        | "published"
        | "archived"
      reference_source:
        | "faiss_corpus"
        | "openalex"
        | "crossref"
        | "semantic_scholar"
        | "manual"
        | "llm_generated"
      section_status:
        | "pending"
        | "generating"
        | "generated"
        | "edited"
        | "failed"
      submission_status:
        | "bookmarked"
        | "preparing"
        | "submitted"
        | "under_review"
        | "accepted"
        | "rejected"
        | "withdrawn"
      subscription_tier: "free" | "pro" | "institution"
      version_source:
        | "generation"
        | "regeneration"
        | "manual_edit"
        | "latex_recompile"
        | "import"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      formatting_mode: ["IEEE", "SPRINGER", "ACM", "ELSEVIER"],
      generation_kind: [
        "full_paper",
        "section",
        "conference_search",
        "idea_analysis",
        "reference_lookup",
      ],
      paper_status: [
        "draft",
        "generating",
        "generated",
        "editing",
        "submitted",
        "published",
        "archived",
      ],
      reference_source: [
        "faiss_corpus",
        "openalex",
        "crossref",
        "semantic_scholar",
        "manual",
        "llm_generated",
      ],
      section_status: [
        "pending",
        "generating",
        "generated",
        "edited",
        "failed",
      ],
      submission_status: [
        "bookmarked",
        "preparing",
        "submitted",
        "under_review",
        "accepted",
        "rejected",
        "withdrawn",
      ],
      subscription_tier: ["free", "pro", "institution"],
      version_source: [
        "generation",
        "regeneration",
        "manual_edit",
        "latex_recompile",
        "import",
      ],
    },
  },
} as const
