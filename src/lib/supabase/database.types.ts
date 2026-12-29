// Generated from the Supabase schema. Regenerate after every migration
// (Supabase MCP `generate_typescript_types`, or `npx supabase gen types typescript`).

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      content_fixed_fields: {
        Row: {
          key: string;
          label: string;
          help_text: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          key: string;
          label: string;
          help_text?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          key?: string;
          label?: string;
          help_text?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      content_revisions: {
        Row: {
          id: string;
          request_id: string;
          round: number;
          stage: string;
          status: string;
          created_at: string;
          created_by: string | null;
          started_at: string | null;
          started_by: string | null;
          resolved_at: string | null;
          resolved_by: string | null;
          resolved_note: string | null;
        };
        Insert: {
          id?: string;
          request_id: string;
          round: number;
          stage: string;
          status?: string;
          created_at?: string;
          created_by?: string | null;
          started_at?: string | null;
          started_by?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          resolved_note?: string | null;
        };
        Update: {
          id?: string;
          request_id?: string;
          round?: number;
          stage?: string;
          status?: string;
          created_at?: string;
          created_by?: string | null;
          started_at?: string | null;
          started_by?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          resolved_note?: string | null;
        };
        Relationships: [];
      };
      content_revision_notes: {
        Row: {
          id: string;
          revision_id: string;
          author_id: string | null;
          author_name: string;
          body: string;
          on_behalf: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          revision_id: string;
          author_id?: string | null;
          author_name: string;
          body: string;
          on_behalf?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          revision_id?: string;
          author_id?: string | null;
          author_name?: string;
          body?: string;
          on_behalf?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "content_revision_notes_revision_id_fkey";
            columns: ["revision_id"];
            isOneToOne: false;
            referencedRelation: "content_revisions";
            referencedColumns: ["id"];
          },
        ];
      };
      content_approvals: {
        Row: {
          id: string;
          request_id: string;
          round: number;
          stage: string;
          approver_id: string | null;
          approver_name: string;
          approver_email: string;
          is_main: boolean;
          on_behalf: boolean;
          note: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          request_id: string;
          round: number;
          stage: string;
          approver_id?: string | null;
          approver_name: string;
          approver_email: string;
          is_main?: boolean;
          on_behalf?: boolean;
          note?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          request_id?: string;
          round?: number;
          stage?: string;
          approver_id?: string | null;
          approver_name?: string;
          approver_email?: string;
          is_main?: boolean;
          on_behalf?: boolean;
          note?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      content_form_questions: {
        Row: {
          id: string;
          section: string;
          label: string;
          help_text: string | null;
          field_type: string;
          options: Json;
          allow_other: boolean;
          required: boolean;
          sort_order: number;
          active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          section?: string;
          label: string;
          help_text?: string | null;
          field_type: string;
          options?: Json;
          allow_other?: boolean;
          required?: boolean;
          sort_order?: number;
          active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          section?: string;
          label?: string;
          help_text?: string | null;
          field_type?: string;
          options?: Json;
          allow_other?: boolean;
          required?: boolean;
          sort_order?: number;
          active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      content_request_log: {
        Row: {
          id: string;
          request_id: string;
          actor_id: string | null;
          action: string;
          from_value: string | null;
          to_value: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          request_id: string;
          actor_id?: string | null;
          action: string;
          from_value?: string | null;
          to_value?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          request_id?: string;
          actor_id?: string | null;
          action?: string;
          from_value?: string | null;
          to_value?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "content_request_log_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      content_feedback: {
        Row: {
          id: string;
          item_id: string;
          user_id: string;
          content_rating: number;
          design_rating: number | null;
          process_rating: number | null;
          comments: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          item_id: string;
          user_id?: string;
          content_rating: number;
          design_rating?: number | null;
          process_rating?: number | null;
          comments?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          item_id?: string;
          user_id?: string;
          content_rating?: number;
          design_rating?: number | null;
          process_rating?: number | null;
          comments?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "content_feedback_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "content_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_feedback_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      content_form_options: {
        Row: {
          id: string;
          list_key: string;
          value: string;
          sort_order: number;
          active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          list_key: string;
          value: string;
          sort_order?: number;
          active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          list_key?: string;
          value?: string;
          sort_order?: number;
          active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      content_abm_records: {
        Row: {
          id: string;
          item_id: string;
          account: string;
          stakeholders: Json;
          channel: string | null;
          channels: string[];
          used_on: string | null;
          sent_by: string | null;
          notes: string | null;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          item_id: string;
          account: string;
          stakeholders?: Json;
          channel?: string | null;
          channels?: string[];
          used_on?: string | null;
          sent_by?: string | null;
          notes?: string | null;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          item_id?: string;
          account?: string;
          stakeholders?: Json;
          channel?: string | null;
          channels?: string[];
          used_on?: string | null;
          sent_by?: string | null;
          notes?: string | null;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      content_asset_types: {
        Row: {
          id: string;
          name: string;
          sort_order: number;
          active: boolean;
          created_at: string;
          revision_limit: number | null;
          requester_visible: boolean;
        };
        Insert: {
          id?: string;
          name: string;
          sort_order?: number;
          active?: boolean;
          created_at?: string;
          revision_limit?: number | null;
          requester_visible?: boolean;
        };
        Update: {
          id?: string;
          name?: string;
          sort_order?: number;
          active?: boolean;
          created_at?: string;
          revision_limit?: number | null;
          requester_visible?: boolean;
        };
        Relationships: [];
      };
      content_items: {
        Row: {
          archived_at: string | null;
          archived_by: string | null;
          id: string;
          title: string;
          stage: string;
          services: string[];
          asset_type: string | null;
          industry: string | null;
          published_on: string | null;
          published_year: number | null;
          page_link: string | null;
          youtube_link: string | null;
          final_link: string | null;
          editable_link: string | null;
          campaign: string | null;
          client: string | null;
          partner: string | null;
          format: string | null;
          award_name: string | null;
          event_name: string | null;
          notes: string | null;
          publicly_available: boolean;
          hidden: boolean;
          writer: string | null;
          approvers: string | null;
          source: string;
          import_key: string | null;
          created_by: string | null;
          created_at: string;
          updated_by: string | null;
          updated_at: string;
          request_id: string | null;
        };
        Insert: {
          archived_at?: string | null;
          archived_by?: string | null;
          id?: string;
          title: string;
          stage?: string;
          services?: string[];
          asset_type?: string | null;
          industry?: string | null;
          published_on?: string | null;
          published_year?: number | null;
          page_link?: string | null;
          youtube_link?: string | null;
          final_link?: string | null;
          editable_link?: string | null;
          campaign?: string | null;
          client?: string | null;
          partner?: string | null;
          format?: string | null;
          award_name?: string | null;
          event_name?: string | null;
          notes?: string | null;
          publicly_available?: boolean;
          hidden?: boolean;
          writer?: string | null;
          approvers?: string | null;
          source?: string;
          import_key?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_by?: string | null;
          updated_at?: string;
          request_id?: string | null;
        };
        Update: {
          archived_at?: string | null;
          archived_by?: string | null;
          id?: string;
          title?: string;
          stage?: string;
          services?: string[];
          asset_type?: string | null;
          industry?: string | null;
          published_on?: string | null;
          published_year?: number | null;
          page_link?: string | null;
          youtube_link?: string | null;
          final_link?: string | null;
          editable_link?: string | null;
          campaign?: string | null;
          client?: string | null;
          partner?: string | null;
          format?: string | null;
          award_name?: string | null;
          event_name?: string | null;
          notes?: string | null;
          publicly_available?: boolean;
          hidden?: boolean;
          writer?: string | null;
          approvers?: string | null;
          source?: string;
          import_key?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_by?: string | null;
          updated_at?: string;
          request_id?: string | null;
        };
        Relationships: [];
      };
      content_request_counters: {
        Row: {
          year: number;
          last_number: number;
        };
        Insert: {
          year: number;
          last_number?: number;
        };
        Update: {
          year?: number;
          last_number?: number;
        };
        Relationships: [];
      };
      content_requests: {
        Row: {
          marketing_initiated: boolean;
          id: string;
          request_code: string | null;
          requester_id: string;
          requester_name: string;
          requester_email: string;
          team_id: string | null;
          campaigns: string[];
          request_type: string | null;
          objectives: string;
          audience: string;
          channels: string[];
          draft_format: string;
          word_count: string;
          draft_link: string;
          template_link: string;
          content_references: string;
          mandatories: string;
          notes: string;
          needed_by: string;
          needs_bu_approval: boolean;
          bu_head_name: string | null;
          bu_head_email: string | null;
          reviewers: Json;
          status: string;
          created_at: string;
          updated_at: string;
          title: string | null;
          campaign: string | null;
          sub_campaign: string | null;
          campaign_notes: string | null;
          industry: string | null;
          services: string[];
          asset_type: string | null;
          due_date: string | null;
          confirmed_at: string | null;
          confirmed_by: string | null;
          return_reason: string | null;
          cancel_reason: string | null;
          proposed_due: string | null;
          proposed_note: string | null;
          proposed_at: string | null;
          date_started: string | null;
          date_completed: string | null;
          editable_link: string | null;
          final_link: string | null;
          published: boolean;
          website_link: string | null;
          youtube_link: string | null;
          design_request_id: string | null;
          design_template_link: string | null;
          editable_links: Json;
          final_links: Json;
          dates_settled_at: string | null;
          main_approver_name: string | null;
          main_approver_email: string | null;
          review_round: number;
          review_since: string | null;
          lead_notified_at: string | null;
          final_without_main: boolean;
          template_status: string | null;
          library_item_id: string | null;
          is_deal: boolean | null;
          deal_name: string | null;
          deal_size: number | null;
          is_abm: boolean | null;
          abm_answers: Json;
        };
        Insert: {
          marketing_initiated?: boolean;
          id?: string;
          request_code?: string | null;
          requester_id?: string;
          requester_name: string;
          requester_email: string;
          team_id?: string | null;
          campaigns?: string[];
          request_type?: string | null;
          objectives: string;
          audience: string;
          channels: string[];
          draft_format: string;
          word_count: string;
          draft_link: string;
          template_link: string;
          content_references: string;
          mandatories: string;
          notes: string;
          needed_by: string;
          needs_bu_approval?: boolean;
          bu_head_name?: string | null;
          bu_head_email?: string | null;
          reviewers?: Json;
          status?: string;
          created_at?: string;
          updated_at?: string;
          title?: string | null;
          campaign?: string | null;
          sub_campaign?: string | null;
          campaign_notes?: string | null;
          industry?: string | null;
          services?: string[];
          asset_type?: string | null;
          due_date?: string | null;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          return_reason?: string | null;
          cancel_reason?: string | null;
          proposed_due?: string | null;
          proposed_note?: string | null;
          proposed_at?: string | null;
          date_started?: string | null;
          date_completed?: string | null;
          editable_link?: string | null;
          final_link?: string | null;
          published?: boolean;
          website_link?: string | null;
          youtube_link?: string | null;
          design_request_id?: string | null;
          design_template_link?: string | null;
          editable_links?: Json;
          final_links?: Json;
          dates_settled_at?: string | null;
          main_approver_name?: string | null;
          main_approver_email?: string | null;
          review_round?: number;
          review_since?: string | null;
          lead_notified_at?: string | null;
          final_without_main?: boolean;
          template_status?: string | null;
          library_item_id?: string | null;
          is_deal?: boolean | null;
          deal_name?: string | null;
          deal_size?: number | null;
          is_abm?: boolean | null;
          abm_answers?: Json;
        };
        Update: {
          marketing_initiated?: boolean;
          id?: string;
          request_code?: string | null;
          requester_id?: string;
          requester_name?: string;
          requester_email?: string;
          team_id?: string | null;
          campaigns?: string[];
          request_type?: string | null;
          objectives?: string;
          audience?: string;
          channels?: string[];
          draft_format?: string;
          word_count?: string;
          draft_link?: string;
          template_link?: string;
          content_references?: string;
          mandatories?: string;
          notes?: string;
          needed_by?: string;
          needs_bu_approval?: boolean;
          bu_head_name?: string | null;
          bu_head_email?: string | null;
          reviewers?: Json;
          status?: string;
          created_at?: string;
          updated_at?: string;
          title?: string | null;
          campaign?: string | null;
          sub_campaign?: string | null;
          campaign_notes?: string | null;
          industry?: string | null;
          services?: string[];
          asset_type?: string | null;
          due_date?: string | null;
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          return_reason?: string | null;
          cancel_reason?: string | null;
          proposed_due?: string | null;
          proposed_note?: string | null;
          proposed_at?: string | null;
          date_started?: string | null;
          date_completed?: string | null;
          editable_link?: string | null;
          final_link?: string | null;
          published?: boolean;
          website_link?: string | null;
          youtube_link?: string | null;
          design_request_id?: string | null;
          design_template_link?: string | null;
          editable_links?: Json;
          final_links?: Json;
          dates_settled_at?: string | null;
          main_approver_name?: string | null;
          main_approver_email?: string | null;
          review_round?: number;
          review_since?: string | null;
          lead_notified_at?: string | null;
          final_without_main?: boolean;
          template_status?: string | null;
          library_item_id?: string | null;
          is_deal?: boolean | null;
          deal_name?: string | null;
          deal_size?: number | null;
          is_abm?: boolean | null;
          abm_answers?: Json;
        };
        Relationships: [
          {
            foreignKeyName: "content_requests_design_request_id_fkey";
            columns: ["design_request_id"];
            isOneToOne: true;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      content_settings: {
        Row: {
          id: number;
          revision_limit: number | null;
          show_hidden_to_all: boolean;
          updated_at: string;
          updated_by: string | null;
          show_abm_section: boolean;
          lead_bypass_days: number;
        };
        Insert: {
          lead_bypass_days?: number;
          id?: number;
          revision_limit?: number | null;
          show_hidden_to_all?: boolean;
          updated_at?: string;
          updated_by?: string | null;
          show_abm_section?: boolean;
        };
        Update: {
          lead_bypass_days?: number;
          id?: number;
          revision_limit?: number | null;
          show_hidden_to_all?: boolean;
          updated_at?: string;
          updated_by?: string | null;
          show_abm_section?: boolean;
        };
        Relationships: [];
      };
      activity_log: {
        Row: {
          action: string;
          actor_id: string | null;
          actor_label: string | null;
          created_at: string;
          from_value: string | null;
          id: string;
          note: string | null;
          request_id: string;
          to_value: string | null;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          actor_label?: string | null;
          created_at?: string;
          from_value?: string | null;
          id?: string;
          note?: string | null;
          request_id: string;
          to_value?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          actor_label?: string | null;
          created_at?: string;
          from_value?: string | null;
          id?: string;
          note?: string | null;
          request_id?: string;
          to_value?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "activity_log_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activity_log_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      announcements: {
        Row: {
          created_at: string;
          created_by: string | null;
          details: string | null;
          ends_on: string | null;
          headline: string;
          id: string;
          in_banner: boolean;
          link_label: string | null;
          link_url: string | null;
          message: string;
          starts_on: string;
          priority: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          details?: string | null;
          ends_on?: string | null;
          headline: string;
          id?: string;
          in_banner?: boolean;
          link_label?: string | null;
          link_url?: string | null;
          message?: string;
          starts_on?: string;
          priority?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          details?: string | null;
          ends_on?: string | null;
          headline?: string;
          id?: string;
          in_banner?: boolean;
          link_label?: string | null;
          link_url?: string | null;
          message?: string;
          starts_on?: string;
          priority?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "announcements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      archive_exports: {
        Row: {
          exported_at: string;
          exported_by: string;
          id: string;
          request_count: number;
          year: number;
        };
        Insert: {
          exported_at?: string;
          exported_by: string;
          id?: string;
          request_count: number;
          year: number;
        };
        Update: {
          exported_at?: string;
          exported_by?: string;
          id?: string;
          request_count?: number;
          year?: number;
        };
        Relationships: [];
      };
      archived_years: {
        Row: {
          archived_at: string;
          archived_by: string | null;
          report: Json;
          requests_removed: number;
          year: number;
        };
        Insert: {
          archived_at?: string;
          archived_by?: string | null;
          report: Json;
          requests_removed: number;
          year: number;
        };
        Update: {
          archived_at?: string;
          archived_by?: string | null;
          report?: Json;
          requests_removed?: number;
          year?: number;
        };
        Relationships: [];
      };
      designers: {
        Row: {
          active: boolean;
          display_name: string;
          email: string;
          id: string;
          user_id: string | null;
        };
        Insert: {
          active?: boolean;
          display_name: string;
          email: string;
          id?: string;
          user_id?: string | null;
        };
        Update: {
          active?: boolean;
          display_name?: string;
          email?: string;
          id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "designers_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      faqs: {
        Row: {
          answer: string;
          id: string;
          hub: string;
          position: number;
          question: string;
          updated_at: string;
          visible: boolean;
        };
        Insert: {
          answer: string;
          id?: string;
          hub?: string;
          position: number;
          question: string;
          updated_at?: string;
          visible?: boolean;
        };
        Update: {
          answer?: string;
          id?: string;
          hub?: string;
          position?: number;
          question?: string;
          updated_at?: string;
          visible?: boolean;
        };
        Relationships: [];
      };
      feedback: {
        Row: {
          comments: string | null;
          id: string;
          output_rating: number;
          process_rating: number;
          request_id: string;
          requester_id: string | null;
          submitted_at: string;
        };
        Insert: {
          comments?: string | null;
          id?: string;
          output_rating: number;
          process_rating: number;
          request_id: string;
          requester_id?: string | null;
          submitted_at?: string;
        };
        Update: {
          comments?: string | null;
          id?: string;
          output_rating?: number;
          process_rating?: number;
          request_id?: string;
          requester_id?: string | null;
          submitted_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "feedback_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: true;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "feedback_requester_id_fkey";
            columns: ["requester_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      form_fixed_fields: {
        Row: {
          help_text: string | null;
          key: string;
          label: string;
          options: Json;
          section: string;
          sort_order: number;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          help_text?: string | null;
          key: string;
          label: string;
          options?: Json;
          section: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          help_text?: string | null;
          key?: string;
          label?: string;
          options?: Json;
          section?: string;
          sort_order?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      form_questions: {
        Row: {
          active: boolean;
          allow_na: boolean;
          allow_other: boolean;
          field_type: Database["public"]["Enums"]["field_type"];
          help_text: string | null;
          id: string;
          is_output_needed: boolean;
          label: string;
          max_value: number | null;
          min_value: number | null;
          options: Json;
          request_type_id: string | null;
          required: boolean;
          section: string | null;
          sort_order: number;
        };
        Insert: {
          active?: boolean;
          allow_na?: boolean;
          allow_other?: boolean;
          field_type: Database["public"]["Enums"]["field_type"];
          help_text?: string | null;
          id?: string;
          is_output_needed?: boolean;
          label: string;
          max_value?: number | null;
          min_value?: number | null;
          options?: Json;
          request_type_id?: string | null;
          required?: boolean;
          section?: string | null;
          sort_order?: number;
        };
        Update: {
          active?: boolean;
          allow_na?: boolean;
          allow_other?: boolean;
          field_type?: Database["public"]["Enums"]["field_type"];
          help_text?: string | null;
          id?: string;
          is_output_needed?: boolean;
          label?: string;
          max_value?: number | null;
          min_value?: number | null;
          options?: Json;
          request_type_id?: string | null;
          required?: boolean;
          section?: string | null;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "form_questions_request_type_id_fkey";
            columns: ["request_type_id"];
            isOneToOne: false;
            referencedRelation: "request_types";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications_log: {
        Row: {
          error: string | null;
          id: string;
          notification_key: string;
          once_only: boolean;
          recipients: string[];
          request_id: string | null;
          sent_at: string;
          status: string;
        };
        Insert: {
          error?: string | null;
          id?: string;
          notification_key: string;
          once_only?: boolean;
          recipients?: string[];
          request_id?: string | null;
          sent_at?: string;
          status?: string;
        };
        Update: {
          error?: string | null;
          id?: string;
          notification_key?: string;
          once_only?: boolean;
          recipients?: string[];
          request_id?: string | null;
          sent_at?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_log_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          team_id: string | null;
          theme: string;
          hidden_approvers: Json;
        };
        Insert: {
          created_at?: string;
          email: string;
          full_name?: string;
          id: string;
          team_id?: string | null;
          theme?: string;
          hidden_approvers?: Json;
        };
        Update: {
          created_at?: string;
          email?: string;
          full_name?: string;
          id?: string;
          team_id?: string | null;
          theme?: string;
          hidden_approvers?: Json;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      request_answers: {
        Row: {
          id: string;
          question_id: string;
          question_label_snapshot: string;
          request_id: string;
          value: Json;
        };
        Insert: {
          id?: string;
          question_id: string;
          question_label_snapshot: string;
          request_id: string;
          value: Json;
        };
        Update: {
          id?: string;
          question_id?: string;
          question_label_snapshot?: string;
          request_id?: string;
          value?: Json;
        };
        Relationships: [
          {
            foreignKeyName: "request_answers_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "form_questions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_answers_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      request_counters: {
        Row: {
          last_value: number;
          year: number;
        };
        Insert: {
          last_value?: number;
          year: number;
        };
        Update: {
          last_value?: number;
          year?: number;
        };
        Relationships: [];
      };
      request_designers: {
        Row: {
          added_at: string;
          added_by: string | null;
          designer_id: string;
          request_id: string;
          responded_at: string | null;
          response: string;
        };
        Insert: {
          added_at?: string;
          added_by?: string | null;
          designer_id: string;
          request_id: string;
          responded_at?: string | null;
          response?: string;
        };
        Update: {
          added_at?: string;
          added_by?: string | null;
          designer_id?: string;
          request_id?: string;
          responded_at?: string | null;
          response?: string;
        };
        Relationships: [
          {
            foreignKeyName: "request_designers_designer_id_fkey";
            columns: ["designer_id"];
            isOneToOne: false;
            referencedRelation: "designers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "request_designers_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
        ];
      };
      revision_requests: {
        Row: {
          id: string;
          request_id: string;
          round: number;
          body: string;
          status: Database["public"]["Enums"]["revision_status"];
          created_by: string | null;
          on_behalf: boolean;
          created_at: string;
          edited_at: string | null;
          started_by: string | null;
          started_at: string | null;
          resolved_by: string | null;
          resolved_at: string | null;
          resolved_note: string | null;
        };
        Insert: {
          id?: string;
          request_id: string;
          round: number;
          body: string;
          status?: Database["public"]["Enums"]["revision_status"];
          created_by?: string | null;
          on_behalf?: boolean;
          created_at?: string;
          edited_at?: string | null;
          started_by?: string | null;
          started_at?: string | null;
          resolved_by?: string | null;
          resolved_at?: string | null;
          resolved_note?: string | null;
        };
        Update: {
          id?: string;
          request_id?: string;
          round?: number;
          body?: string;
          status?: Database["public"]["Enums"]["revision_status"];
          created_by?: string | null;
          on_behalf?: boolean;
          created_at?: string;
          edited_at?: string | null;
          started_by?: string | null;
          started_at?: string | null;
          resolved_by?: string | null;
          resolved_at?: string | null;
          resolved_note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "revision_requests_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "revision_requests_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "revision_requests_started_by_fkey";
            columns: ["started_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "revision_requests_resolved_by_fkey";
            columns: ["resolved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      request_types: {
        Row: {
          active: boolean;
          id: string;
          name: string;
          sort_order: number;
        };
        Insert: {
          active?: boolean;
          id?: string;
          name: string;
          sort_order?: number;
        };
        Update: {
          active?: boolean;
          id?: string;
          name?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      requests: {
        Row: {
          accepted_notice_at: string | null;
          acknowledged_at: string | null;
          bu_head_email: string | null;
          bu_head_name: string | null;
          is_rush: boolean;
          tier: number | null;
          assigned_designer_id: string | null;
          cancel_reason: string | null;
          cancelled_by: string | null;
          anonymized_at: string | null;
          project_overview: string | null;
          created_at: string;
          date_completed: string | null;
          date_needed: string;
          dates_settled_at: string | null;
          review_since: string | null;
          date_started: string | null;
          deal_name: string | null;
          deal_size: number | null;
          designer_change_pending: boolean;
          accepted_designer_ids: string[];
          designer_ids: string[];
          designer_responded_at: string | null;
          designer_response: string | null;
          final_approver_email: string;
          final_approver_name: string;
          first_draft_at: string | null;
          first_draft_due: string | null;
          id: string;
          is_deal: boolean;
          link_to_output: string | null;
          link_to_output_2: string | null;
          link_to_output_3: string | null;
          on_hold_checked_at: string | null;
          on_hold_from: Database["public"]["Enums"]["request_status"] | null;
          on_hold_reason: string | null;
          rush_status: string | null;
          rush_decided_by: string | null;
          rush_decided_at: string | null;
          rush_decline_reason: string | null;
          proposed_first_draft_due: string | null;
          proposed_date_needed: string | null;
          proposed_by: string | null;
          proposed_at: string | null;
          proposed_note: string | null;
          on_hold_since: string | null;
          link_label_1: string | null;
          link_label_2: string | null;
          link_label_3: string | null;
          output_needed: string;
          reassign_reason: string | null;
          request_code: string;
          request_type_id: string;
          requester_email: string;
          requester_id: string | null;
          requester_name: string;
          return_reason: string | null;
          returned_by: string | null;
          review_round: number;
          status: Database["public"]["Enums"]["request_status"];
          team_id: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          accepted_notice_at?: string | null;
          acknowledged_at?: string | null;
          bu_head_email?: string | null;
          bu_head_name?: string | null;
          is_rush?: boolean;
          tier?: number | null;
          assigned_designer_id?: string | null;
          cancel_reason?: string | null;
          cancelled_by?: string | null;
          anonymized_at?: string | null;
          project_overview?: string | null;
          created_at?: string;
          date_completed?: string | null;
          date_needed: string;
          dates_settled_at?: string | null;
          review_since?: string | null;
          date_started?: string | null;
          deal_name?: string | null;
          deal_size?: number | null;
          designer_change_pending?: boolean;
          accepted_designer_ids?: string[];
          designer_ids?: string[];
          designer_responded_at?: string | null;
          designer_response?: string | null;
          final_approver_email: string;
          final_approver_name: string;
          first_draft_at?: string | null;
          first_draft_due?: string | null;
          id?: string;
          is_deal?: boolean;
          link_to_output?: string | null;
          link_to_output_2?: string | null;
          link_to_output_3?: string | null;
          on_hold_checked_at?: string | null;
          on_hold_from?: Database["public"]["Enums"]["request_status"] | null;
          on_hold_reason?: string | null;
          rush_status?: string | null;
          rush_decided_by?: string | null;
          rush_decided_at?: string | null;
          rush_decline_reason?: string | null;
          proposed_first_draft_due?: string | null;
          proposed_date_needed?: string | null;
          proposed_by?: string | null;
          proposed_at?: string | null;
          proposed_note?: string | null;
          on_hold_since?: string | null;
          link_label_1?: string | null;
          link_label_2?: string | null;
          link_label_3?: string | null;
          output_needed: string;
          reassign_reason?: string | null;
          request_code: string;
          request_type_id: string;
          requester_email: string;
          requester_id?: string | null;
          requester_name: string;
          return_reason?: string | null;
          returned_by?: string | null;
          review_round?: number;
          status?: Database["public"]["Enums"]["request_status"];
          team_id: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          accepted_notice_at?: string | null;
          acknowledged_at?: string | null;
          bu_head_email?: string | null;
          bu_head_name?: string | null;
          is_rush?: boolean;
          tier?: number | null;
          assigned_designer_id?: string | null;
          cancel_reason?: string | null;
          cancelled_by?: string | null;
          anonymized_at?: string | null;
          project_overview?: string | null;
          created_at?: string;
          date_completed?: string | null;
          date_needed?: string;
          dates_settled_at?: string | null;
          review_since?: string | null;
          date_started?: string | null;
          deal_name?: string | null;
          deal_size?: number | null;
          designer_change_pending?: boolean;
          accepted_designer_ids?: string[];
          designer_ids?: string[];
          designer_responded_at?: string | null;
          designer_response?: string | null;
          final_approver_email?: string;
          final_approver_name?: string;
          first_draft_at?: string | null;
          first_draft_due?: string | null;
          id?: string;
          is_deal?: boolean;
          link_to_output?: string | null;
          link_to_output_2?: string | null;
          link_to_output_3?: string | null;
          on_hold_checked_at?: string | null;
          on_hold_from?: Database["public"]["Enums"]["request_status"] | null;
          on_hold_reason?: string | null;
          rush_status?: string | null;
          rush_decided_by?: string | null;
          rush_decided_at?: string | null;
          rush_decline_reason?: string | null;
          proposed_first_draft_due?: string | null;
          proposed_date_needed?: string | null;
          proposed_by?: string | null;
          proposed_at?: string | null;
          proposed_note?: string | null;
          on_hold_since?: string | null;
          link_label_1?: string | null;
          link_label_2?: string | null;
          link_label_3?: string | null;
          output_needed?: string;
          reassign_reason?: string | null;
          request_code?: string;
          request_type_id?: string;
          requester_email?: string;
          requester_id?: string | null;
          requester_name?: string;
          return_reason?: string | null;
          returned_by?: string | null;
          review_round?: number;
          status?: Database["public"]["Enums"]["request_status"];
          team_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "requests_rush_decided_by_fkey";
            columns: ["rush_decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_proposed_by_fkey";
            columns: ["proposed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_assigned_designer_id_fkey";
            columns: ["assigned_designer_id"];
            isOneToOne: false;
            referencedRelation: "designers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_request_type_id_fkey";
            columns: ["request_type_id"];
            isOneToOne: false;
            referencedRelation: "request_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_requester_id_fkey";
            columns: ["requester_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "requests_tier_fkey";
            columns: ["tier"];
            isOneToOne: false;
            referencedRelation: "tiers";
            referencedColumns: ["id"];
          },
        ];
      };
      tier_mapping: {
        Row: {
          option: string;
          request_type_id: string;
          tier: number;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          option?: string;
          request_type_id: string;
          tier: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          option?: string;
          request_type_id?: string;
          tier?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tier_mapping_request_type_id_fkey";
            columns: ["request_type_id"];
            isOneToOne: false;
            referencedRelation: "request_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tier_mapping_tier_fkey";
            columns: ["tier"];
            isOneToOne: false;
            referencedRelation: "tiers";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_subscriptions: {
        Row: {
          user_id: string;
          topic: string;
          added_by: string | null;
          created_at: string;
        };
        Insert: {
          user_id: string;
          topic: string;
          added_by?: string | null;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          topic?: string;
          added_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_subscriptions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      social_date_categories: {
        Row: {
          id: string;
          name: string;
          color: string;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          color?: string;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          color?: string;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      social_internal_event_types: {
        Row: {
          id: string;
          name: string;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      social_dates: {
        Row: {
          id: string;
          title: string;
          category_id: string | null;
          event_type: string | null;
          event_kind: string | null;
          event_services: string[] | null;
          event_industry: string | null;
          event_participation: string[] | null;
          event_sponsorship: string | null;
          event_attendee_count: number | null;
          event_attendees: string | null;
          event_awards: string | null;
          event_speakers: string | null;
          start_time: string | null;
          end_time: string | null;
          location: string | null;
          tentative: boolean;
          audience: string | null;
          month: number;
          day: number | null;
          rule: string;
          nth: number | null;
          weekday: number | null;
          year: number | null;
          on_calendar: boolean;
          release_time: string | null;
          blocked: boolean;
          note: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          category_id: string | null;
          event_type: string | null;
          event_kind?: string | null;
          event_services?: string[] | null;
          event_industry?: string | null;
          event_participation?: string[] | null;
          event_sponsorship?: string | null;
          event_attendee_count?: number | null;
          event_attendees?: string | null;
          event_awards?: string | null;
          event_speakers?: string | null;
          start_time: string | null;
          end_time: string | null;
          location: string | null;
          tentative?: boolean;
          audience?: string | null;
          month: number;
          day: number | null;
          rule: string;
          nth: number | null;
          weekday: number | null;
          year: number | null;
          on_calendar?: boolean;
          release_time?: string | null;
          blocked?: boolean;
          note?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          category_id?: string | null;
          event_type?: string | null;
          event_kind?: string | null;
          event_services?: string[] | null;
          event_industry?: string | null;
          event_participation?: string[] | null;
          event_sponsorship?: string | null;
          event_attendee_count?: number | null;
          event_attendees?: string | null;
          event_awards?: string | null;
          event_speakers?: string | null;
          start_time?: string | null;
          end_time?: string | null;
          location?: string | null;
          tentative?: boolean;
          audience?: string | null;
          month?: number;
          day?: number | null;
          rule?: string;
          nth?: number | null;
          weekday?: number | null;
          year?: number | null;
          on_calendar?: boolean;
          release_time?: string | null;
          blocked?: boolean;
          note?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "social_dates_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "social_date_categories";
            referencedColumns: ["id"];
          },
        ];
      };
      social_post_activity: {
        Row: {
          id: string;
          post_id: string;
          actor_id: string | null;
          action: string;
          detail: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          actor_id?: string | null;
          action: string;
          detail?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          post_id?: string;
          actor_id?: string | null;
          action?: string;
          detail?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "social_post_activity_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "social_posts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "social_post_activity_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      social_fields: {
        Row: {
          id: string;
          key: string;
          label: string;
          help_text: string | null;
          field_type: string;
          options: Json;
          option_colors: Json;
          allow_other: boolean;
          depends_on: string | null;
          option_parents: Json;
          allow_na: boolean;
          option_help: Json;
          design_options: Json;
          required: boolean;
          sort_order: number;
          active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          key: string;
          label: string;
          help_text?: string | null;
          field_type: string;
          options?: Json;
          option_colors?: Json;
          allow_other?: boolean;
          depends_on?: string | null;
          option_parents?: Json;
          allow_na?: boolean;
          option_help?: Json;
          design_options?: Json;
          required?: boolean;
          sort_order?: number;
          active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          key?: string;
          label?: string;
          help_text?: string | null;
          field_type?: string;
          options?: Json;
          option_colors?: Json;
          allow_other?: boolean;
          depends_on?: string | null;
          option_parents?: Json;
          allow_na?: boolean;
          option_help?: Json;
          design_options?: Json;
          required?: boolean;
          sort_order?: number;
          active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      social_month_themes: {
        Row: {
          month: string;
          theme: string;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          month: string;
          theme: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          month?: string;
          theme?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      social_posts: {
        Row: {
          id: string;
          title: string;
          status: Database["public"]["Enums"]["social_post_status"];
          publish_date: string | null;
          publish_time: string | null;
          fields: Json;
          position: number;
          content_finalized: boolean;
          published_links: string[];
          platform_links: Json;
          bu_approval_note: string | null;
          lead_approval_note: string | null;
          design_template: boolean;
          design_links: string[];
          template_status: string | null;
          design_request_id: string | null;
          created_by: string | null;
          updated_by: string | null;
          created_at: string;
          updated_at: string;
          content_request_id: string | null;
        };
        Insert: {
          id?: string;
          title: string;
          status?: Database["public"]["Enums"]["social_post_status"];
          publish_date?: string | null;
          publish_time?: string | null;
          fields?: Json;
          position?: number;
          content_finalized?: boolean;
          published_links?: string[];
          platform_links?: Json;
          bu_approval_note?: string | null;
          lead_approval_note?: string | null;
          design_template?: boolean;
          design_links?: string[];
          template_status?: string | null;
          design_request_id?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
          content_request_id?: string | null;
        };
        Update: {
          id?: string;
          title?: string;
          status?: Database["public"]["Enums"]["social_post_status"];
          publish_date?: string | null;
          publish_time?: string | null;
          fields?: Json;
          position?: number;
          content_finalized?: boolean;
          published_links?: string[];
          platform_links?: Json;
          bu_approval_note?: string | null;
          lead_approval_note?: string | null;
          design_template?: boolean;
          design_links?: string[];
          template_status?: string | null;
          design_request_id?: string | null;
          created_by?: string | null;
          updated_by?: string | null;
          created_at?: string;
          updated_at?: string;
          content_request_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "social_posts_content_request_id_fkey";
            columns: ["content_request_id"];
            isOneToOne: false;
            referencedRelation: "content_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "social_posts_design_request_id_fkey";
            columns: ["design_request_id"];
            isOneToOne: false;
            referencedRelation: "requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "social_posts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "social_posts_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      tiers: {
        Row: {
          deliverables: string;
          final_days: number;
          first_draft_days: number;
          id: number;
          name: string;
          revision_rounds: number;
          updated_at: string;
          updated_by: string | null;
          wip_points: number;
        };
        Insert: {
          deliverables?: string;
          final_days: number;
          first_draft_days: number;
          id: number;
          name: string;
          revision_rounds: number;
          updated_at?: string;
          updated_by?: string | null;
          wip_points: number;
        };
        Update: {
          deliverables?: string;
          final_days?: number;
          first_draft_days?: number;
          id?: number;
          name?: string;
          revision_rounds?: number;
          updated_at?: string;
          updated_by?: string | null;
          wip_points?: number;
        };
        Relationships: [];
      };
      setting_access: {
        Row: {
          added_at: string;
          added_by: string | null;
          area: string;
          user_id: string;
        };
        Insert: {
          added_at?: string;
          added_by?: string | null;
          area: string;
          user_id: string;
        };
        Update: {
          added_at?: string;
          added_by?: string | null;
          area?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "setting_access_added_by_fkey";
            columns: ["added_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "setting_access_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      team_members: {
        Row: {
          added_at: string;
          designer_display_name: string | null;
          copy_lead_emails: boolean;
          copy_requester_emails: boolean;
          email: string;
          full_name: string;
          roles: Database["public"]["Enums"]["app_role"][];
        };
        Insert: {
          added_at?: string;
          designer_display_name?: string | null;
          copy_lead_emails?: boolean;
          copy_requester_emails?: boolean;
          email: string;
          full_name: string;
          roles?: Database["public"]["Enums"]["app_role"][];
        };
        Update: {
          added_at?: string;
          designer_display_name?: string | null;
          copy_lead_emails?: boolean;
          copy_requester_emails?: boolean;
          email?: string;
          full_name?: string;
          roles?: Database["public"]["Enums"]["app_role"][];
        };
        Relationships: [];
      };
      teams: {
        Row: {
          active: boolean;
          id: string;
          is_marketing: boolean;
          name: string;
          sort_order: number;
        };
        Insert: {
          active?: boolean;
          id?: string;
          is_marketing?: boolean;
          name: string;
          sort_order?: number;
        };
        Update: {
          active?: boolean;
          id?: string;
          is_marketing?: boolean;
          name?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      has_role: {
        Args: { r: Database["public"]["Enums"]["app_role"] };
        Returns: boolean;
      };
      can_edit_tiers: { Args: never; Returns: boolean };
      has_setting_access: { Args: { p_area: string }; Returns: boolean };
      estimate_tier: { Args: { p_output: string; p_type: string }; Returns: number };
      is_rush_for: { Args: { p_final: string; p_first: string; p_tier: number }; Returns: boolean };
      keep_alive: { Args: never; Returns: string };
      content_request_revision: { Args: { p_request: string; p_body: string; p_on_behalf?: boolean }; Returns: string };
      content_update_revision_note: { Args: { p_note: string; p_body: string }; Returns: undefined };
      content_start_revision: { Args: { p_request: string }; Returns: undefined };
      content_resolve_revision: { Args: { p_request: string; p_note?: string }; Returns: undefined };
      content_approve: { Args: { p_request: string; p_note?: string }; Returns: string };
      content_lead_approve: { Args: { p_request: string; p_reason: string }; Returns: string };
      content_move_to_final: { Args: { p_request: string }; Returns: undefined };
      content_reviewer_kind: { Args: { p_request: string }; Returns: string };
      content_working_days_since: { Args: { p: string }; Returns: number };
      working_days_until: { Args: { p_date: string }; Returns: number };
      is_holiday: { Args: { p_day: string }; Returns: boolean };
      off_days: { Args: { p_from: string; p_to: string }; Returns: string[] };
      keep_on_hold: { Args: { p_request_id: string }; Returns: Json };
      log_archive_export: { Args: { p_count: number; p_year: number }; Returns: undefined };
      resume_request: { Args: { p_request_id: string }; Returns: Json };
      hook_restrict_signup_domain: { Args: { event: Json }; Returns: Json };
      is_admin: { Args: never; Returns: boolean };
      is_admin_only: { Args: never; Returns: boolean };
      is_manager: { Args: never; Returns: boolean };
      is_staff: { Args: never; Returns: boolean };
      is_super_admin: { Args: never; Returns: boolean };
      remove_team_member: { Args: { p_email: string }; Returns: undefined };
      save_team_member: {
        Args: {
          p_copy_lead_emails: boolean;
          p_copy_requester_emails: boolean;
          p_designer_name: string;
          p_email: string;
          p_full_name: string;
          p_roles: Database["public"]["Enums"]["app_role"][];
        };
        Returns: undefined;
      };
      submit_request: { Args: { payload: Json }; Returns: Json };
      designer_respond: {
        Args: { p_accept: boolean; p_reason: string; p_request_id: string };
        Returns: Json;
      };
      set_request_designers: { Args: { p_designer_ids: string[]; p_request_id: string }; Returns: Json };
      add_me_as_designer: { Args: { p_request_id: string }; Returns: Json };
      app_usage: { Args: never; Returns: Json };
      archive_status: { Args: { p_year: number }; Returns: Json };
      archive_year: { Args: { p_expected: number; p_report: Json; p_year: number }; Returns: Json };
      return_request: { Args: { p_reason: string; p_request_id: string }; Returns: Json };
      cancel_my_request: { Args: { p_reason: string; p_request_id: string }; Returns: Json };
      cancel_request: { Args: { p_reason: string; p_request_id: string }; Returns: Json };
      put_on_hold: { Args: { p_reason: string; p_request_id: string }; Returns: Json };
      decide_rush: { Args: { p_approve: boolean; p_reason: string | null; p_request_id: string }; Returns: Json };
      propose_dates: {
        Args: { p_final: string; p_first: string; p_note: string | null; p_request_id: string };
        Returns: Json;
      };
      accept_proposed_dates: { Args: { p_request_id: string }; Returns: Json };
      request_revision: { Args: { p_body: string; p_request_id: string }; Returns: Json };
      update_revision: { Args: { p_body: string; p_revision_id: string }; Returns: undefined };
      start_revision: { Args: { p_revision_id: string }; Returns: undefined };
      resolve_revision: { Args: { p_note: string | null; p_revision_id: string }; Returns: Json };
      approve_final_output: { Args: { p_request_id: string }; Returns: Json };
      auto_complete_review: { Args: { p_request_id: string }; Returns: boolean };
      is_request_team: { Args: { p_request_id: string }; Returns: boolean };
      is_marketing_lead: { Args: never; Returns: boolean };
      set_request_tier: { Args: { p_request_id: string; p_rush: boolean | null; p_tier: number }; Returns: Json };
      last_review_round: { Args: { p_tier: number }; Returns: number };
      can_manage_members: { Args: never; Returns: boolean };
      can_post_announcements: { Args: never; Returns: boolean };
      submit_feedback: {
        Args: { p_comments: string; p_output: number; p_process: number; p_request_code: string };
        Returns: Json;
      };
      update_request_specs: { Args: { p_answers: Json; p_request_id: string }; Returns: Json };
      update_request: { Args: { p_request_id: string; payload: Json }; Returns: Json };
      sync_team_roster: { Args: never; Returns: undefined };
      sync_user_roles: { Args: { uid: string }; Returns: undefined };
    };
    Enums: {
      app_role:
        | "super_admin"
        | "admin"
        | "marketing_lead"
        | "lead_designer"
        | "designer"
        | "content_writer"
        | "sales"
        | "requester";
      field_type: "short_text" | "long_text" | "url" | "single_select" | "multi_select" | "date" | "email" | "number";
      revision_status: "open" | "in_progress" | "resolved";
      social_post_status: "idea" | "placeholder" | "planned" | "scheduled" | "published" | "cancelled";
      request_status:
        | "new_request"
        | "designer_assigned"
        | "in_progress"
        | "for_review"
        | "for_review_v2"
        | "for_review_v3"
        | "for_review_v4"
        | "for_revision"
        | "completed"
        | "rejected"
        | "cancelled"
        | "on_hold";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "super_admin",
        "admin",
        "marketing_lead",
        "lead_designer",
        "designer",
        "content_writer",
        "sales",
        "requester",
      ],
      field_type: ["short_text", "long_text", "url", "single_select", "multi_select", "date", "email", "number"],
      revision_status: ["open", "in_progress", "resolved"],
      social_post_status: ["idea", "placeholder", "planned", "scheduled", "published", "cancelled"],
      request_status: [
        "new_request",
        "designer_assigned",
        "in_progress",
        "for_review",
        "for_review_v2",
        "for_review_v3",
        "for_review_v4",
        "for_revision",
        "completed",
        "rejected",
        "cancelled",
        "on_hold",
      ],
    },
  },
} as const;
