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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      admin_invites: {
        Row: {
          created_at: string
          email: string
          id: string
          invite_role: string
          invited_by: string
          org_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          invite_role?: string
          invited_by: string
          org_id: string
          status?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          invite_role?: string
          invited_by?: string
          org_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_invites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agreement_templates: {
        Row: {
          body: string
          created_at: string
          id: string
          name: string
          org_id: string | null
          partner_id: string | null
          updated_at: string
          visible_to_all: boolean
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          name: string
          org_id?: string | null
          partner_id?: string | null
          updated_at?: string
          visible_to_all?: boolean
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          name?: string
          org_id?: string | null
          partner_id?: string | null
          updated_at?: string
          visible_to_all?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "agreement_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreement_templates_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      agreements: {
        Row: {
          audit_trail: NonNullable<Json>
          body: string
          created_at: string
          id: string
          is_planner_approved: boolean
          org_id: string | null
          planner_signature_data: string | null
          planner_signed_at: string | null
          planner_signer_id: string | null
          signature_data: string | null
          signature_method: string | null
          signed_at: string | null
          signed_by_name: string | null
          signer_ip: string | null
          status: string
          title: string
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audit_trail?: NonNullable<Json>
          body?: string
          created_at?: string
          id?: string
          is_planner_approved?: boolean
          org_id?: string | null
          planner_signature_data?: string | null
          planner_signed_at?: string | null
          planner_signer_id?: string | null
          signature_data?: string | null
          signature_method?: string | null
          signed_at?: string | null
          signed_by_name?: string | null
          signer_ip?: string | null
          status?: string
          title: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          audit_trail?: NonNullable<Json>
          body?: string
          created_at?: string
          id?: string
          is_planner_approved?: boolean
          org_id?: string | null
          planner_signature_data?: string | null
          planner_signed_at?: string | null
          planner_signer_id?: string | null
          signature_data?: string | null
          signature_method?: string | null
          signed_at?: string | null
          signed_by_name?: string | null
          signer_ip?: string | null
          status?: string
          title?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agreements_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreements_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      alert_actions: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          key: string
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          key: string
          label: string
          sort_order?: number
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      alert_preferences: {
        Row: {
          action_key: string
          created_at: string
          id: string
          mode: string
          org_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_key: string
          created_at?: string
          id?: string
          mode?: string
          org_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          action_key?: string
          created_at?: string
          id?: string
          mode?: string
          org_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alert_preferences_action_key_fkey"
            columns: ["action_key"]
            isOneToOne: false
            referencedRelation: "alert_actions"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "alert_preferences_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      app_config: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      appointment_intake_fields: {
        Row: {
          booking_page_id: string
          created_at: string
          field_name: string
          field_options: Json | null
          field_type: string
          id: string
          is_required: boolean
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          booking_page_id: string
          created_at?: string
          field_name: string
          field_options?: Json | null
          field_type?: string
          id?: string
          is_required?: boolean
          sort_order?: number
        }
        Update: {
          booking_page_id?: string
          created_at?: string
          field_name?: string
          field_options?: Json | null
          field_type?: string
          id?: string
          is_required?: boolean
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "appointment_intake_fields_booking_page_id_fkey"
            columns: ["booking_page_id"]
            isOneToOne: false
            referencedRelation: "booking_pages"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          booking_page_id: string
          cancellation_reason: string | null
          cancelled_at: string | null
          client_id: string | null
          created_at: string
          end_time: string
          guest_email: string
          guest_name: string
          guest_phone: string | null
          host_user_id: string
          id: string
          intake_responses: Json | null
          manage_token: string
          meeting_link: string | null
          notes: string | null
          org_id: string
          start_time: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_page_id: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          client_id?: string | null
          created_at?: string
          end_time: string
          guest_email: string
          guest_name: string
          guest_phone?: string | null
          host_user_id: string
          id?: string
          intake_responses?: Json | null
          manage_token?: string
          meeting_link?: string | null
          notes?: string | null
          org_id: string
          start_time: string
          status?: string
          updated_at?: string
        }
        Update: {
          booking_page_id?: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          client_id?: string | null
          created_at?: string
          end_time?: string
          guest_email?: string
          guest_name?: string
          guest_phone?: string | null
          host_user_id?: string
          id?: string
          intake_responses?: Json | null
          manage_token?: string
          meeting_link?: string | null
          notes?: string | null
          org_id?: string
          start_time?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_booking_page_id_fkey"
            columns: ["booking_page_id"]
            isOneToOne: false
            referencedRelation: "booking_pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      appsumo_licenses: {
        Row: {
          appsumo_created_at: string | null
          created_at: string
          extra: NonNullable<Json>
          last_event: string | null
          license_key: string
          org_id: string | null
          parent_license_key: string | null
          partner_plan_name: string | null
          prev_license_key: string | null
          redeemed_at: string | null
          redeemed_by: string | null
          status: string
          tier: number
          unit_quantity: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appsumo_created_at?: string | null
          created_at?: string
          extra?: NonNullable<Json>
          last_event?: string | null
          license_key: string
          org_id?: string | null
          parent_license_key?: string | null
          partner_plan_name?: string | null
          prev_license_key?: string | null
          redeemed_at?: string | null
          redeemed_by?: string | null
          status?: string
          tier?: number
          unit_quantity?: number | null
          updated_at?: string
        }
        Update: {
          appsumo_created_at?: string | null
          created_at?: string
          extra?: NonNullable<Json>
          last_event?: string | null
          license_key?: string
          org_id?: string | null
          parent_license_key?: string | null
          partner_plan_name?: string | null
          prev_license_key?: string | null
          redeemed_at?: string | null
          redeemed_by?: string | null
          status?: string
          tier?: number
          unit_quantity?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appsumo_licenses_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      availability_schedules: {
        Row: {
          booking_page_id: string
          created_at: string
          day_of_week: number
          end_time: string
          id: string
          is_available: boolean
          start_time: string
        }
        ComputedFields: never
        Insert: {
          booking_page_id: string
          created_at?: string
          day_of_week: number
          end_time?: string
          id?: string
          is_available?: boolean
          start_time?: string
        }
        Update: {
          booking_page_id?: string
          created_at?: string
          day_of_week?: number
          end_time?: string
          id?: string
          is_available?: boolean
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "availability_schedules_booking_page_id_fkey"
            columns: ["booking_page_id"]
            isOneToOne: false
            referencedRelation: "booking_pages"
            referencedColumns: ["id"]
          },
        ]
      }
      beta_settings: {
        Row: {
          beta_duration_months: number
          id: string
          max_testers: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          beta_duration_months?: number
          id?: string
          max_testers?: number
          updated_at?: string
        }
        Update: {
          beta_duration_months?: number
          id?: string
          max_testers?: number
          updated_at?: string
        }
        Relationships: []
      }
      beta_testers: {
        Row: {
          beta_ends_at: string
          beta_starts_at: string
          bug_count: number
          chosen_post_beta_plan: string | null
          company_name: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          last_bug_at: string | null
          notes: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          beta_ends_at?: string
          beta_starts_at?: string
          bug_count?: number
          chosen_post_beta_plan?: string | null
          company_name?: string | null
          created_at?: string
          email: string
          full_name: string
          id?: string
          last_bug_at?: string | null
          notes?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          beta_ends_at?: string
          beta_starts_at?: string
          bug_count?: number
          chosen_post_beta_plan?: string | null
          company_name?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          last_bug_at?: string | null
          notes?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      block_event_tags: {
        Row: {
          block_event_id: string
          created_at: string
          id: string
          label_id: string | null
          tag_id: string | null
        }
        ComputedFields: never
        Insert: {
          block_event_id: string
          created_at?: string
          id?: string
          label_id?: string | null
          tag_id?: string | null
        }
        Update: {
          block_event_id?: string
          created_at?: string
          id?: string
          label_id?: string | null
          tag_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "block_event_tags_block_event_id_fkey"
            columns: ["block_event_id"]
            isOneToOne: false
            referencedRelation: "block_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "block_event_tags_label_id_fkey"
            columns: ["label_id"]
            isOneToOne: false
            referencedRelation: "itinerary_labels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "block_event_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      block_event_vendors: {
        Row: {
          block_event_id: string
          created_at: string
          id: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          block_event_id: string
          created_at?: string
          id?: string
          vendor_id: string
        }
        Update: {
          block_event_id?: string
          created_at?: string
          id?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "block_event_vendors_block_event_id_fkey"
            columns: ["block_event_id"]
            isOneToOne: false
            referencedRelation: "block_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "block_event_vendors_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      block_events: {
        Row: {
          block_id: string
          client_editable: boolean
          client_visible: boolean
          confirmation_number: string | null
          cost: number | null
          created_at: string
          description: string | null
          end_time: string | null
          file_name: string | null
          file_url: string | null
          id: string
          internal_notes: string | null
          item_date: string | null
          location_name: string | null
          notes: string | null
          sort_order: number
          start_time: string | null
          status: string
          tags: string[]
          title: string
          updated_at: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          block_id: string
          client_editable?: boolean
          client_visible?: boolean
          confirmation_number?: string | null
          cost?: number | null
          created_at?: string
          description?: string | null
          end_time?: string | null
          file_name?: string | null
          file_url?: string | null
          id?: string
          internal_notes?: string | null
          item_date?: string | null
          location_name?: string | null
          notes?: string | null
          sort_order?: number
          start_time?: string | null
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          block_id?: string
          client_editable?: boolean
          client_visible?: boolean
          confirmation_number?: string | null
          cost?: number | null
          created_at?: string
          description?: string | null
          end_time?: string | null
          file_name?: string | null
          file_url?: string | null
          id?: string
          internal_notes?: string | null
          item_date?: string | null
          location_name?: string | null
          notes?: string | null
          sort_order?: number
          start_time?: string | null
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "block_events_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "itinerary_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "block_events_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      blocked_dates: {
        Row: {
          created_at: string
          created_by: string
          end_date: string
          id: string
          label: string | null
          org_id: string
          start_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          end_date: string
          id?: string
          label?: string | null
          org_id: string
          start_date: string
        }
        Update: {
          created_at?: string
          created_by?: string
          end_date?: string
          id?: string
          label?: string | null
          org_id?: string
          start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocked_dates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_posts: {
        Row: {
          author_id: string | null
          author_name: string | null
          category: string | null
          content_html: string
          content_json: Json | null
          cover_image_url: string | null
          created_at: string
          excerpt: string | null
          id: string
          published_at: string | null
          read_minutes: number
          seo_canonical: string | null
          seo_description: string | null
          seo_focus_keyword: string | null
          seo_noindex: boolean
          seo_og_image: string | null
          seo_title: string | null
          slug: string
          status: string
          tags: string[] | null
          title: string
          updated_at: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string | null
          category?: string | null
          content_html?: string
          content_json?: Json | null
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          published_at?: string | null
          read_minutes?: number
          seo_canonical?: string | null
          seo_description?: string | null
          seo_focus_keyword?: string | null
          seo_noindex?: boolean
          seo_og_image?: string | null
          seo_title?: string | null
          slug: string
          status?: string
          tags?: string[] | null
          title: string
          updated_at?: string
          view_count?: number
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          category?: string | null
          content_html?: string
          content_json?: Json | null
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          published_at?: string | null
          read_minutes?: number
          seo_canonical?: string | null
          seo_description?: string | null
          seo_focus_keyword?: string | null
          seo_noindex?: boolean
          seo_og_image?: string | null
          seo_title?: string | null
          slug?: string
          status?: string
          tags?: string[] | null
          title?: string
          updated_at?: string
          view_count?: number
        }
        Relationships: []
      }
      booking_links: {
        Row: {
          agreement_id: string | null
          agreement_template_id: string | null
          appendix_body: string | null
          appendix_enabled: boolean
          appendix_title: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          etransfer_date: string | null
          form_id: string | null
          id: string
          invoice_items: Json | null
          manual_input_values: Json | null
          org_id: string | null
          payment_method: string | null
          payment_term_id: string | null
          signers: Json | null
          signing_state: string
          started_at: string | null
          status: string
          tax_rate: number | null
          token: string
          trip_id: string
          updated_at: string
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          agreement_id?: string | null
          agreement_template_id?: string | null
          appendix_body?: string | null
          appendix_enabled?: boolean
          appendix_title?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          etransfer_date?: string | null
          form_id?: string | null
          id?: string
          invoice_items?: Json | null
          manual_input_values?: Json | null
          org_id?: string | null
          payment_method?: string | null
          payment_term_id?: string | null
          signers?: Json | null
          signing_state?: string
          started_at?: string | null
          status?: string
          tax_rate?: number | null
          token?: string
          trip_id: string
          updated_at?: string
          viewed_at?: string | null
        }
        Update: {
          agreement_id?: string | null
          agreement_template_id?: string | null
          appendix_body?: string | null
          appendix_enabled?: boolean
          appendix_title?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          etransfer_date?: string | null
          form_id?: string | null
          id?: string
          invoice_items?: Json | null
          manual_input_values?: Json | null
          org_id?: string | null
          payment_method?: string | null
          payment_term_id?: string | null
          signers?: Json | null
          signing_state?: string
          started_at?: string | null
          status?: string
          tax_rate?: number | null
          token?: string
          trip_id?: string
          updated_at?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "booking_links_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "agreements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_links_agreement_template_id_fkey"
            columns: ["agreement_template_id"]
            isOneToOne: false
            referencedRelation: "agreement_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_links_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_links_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_links_payment_term_id_fkey"
            columns: ["payment_term_id"]
            isOneToOne: false
            referencedRelation: "payment_terms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_links_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_pages: {
        Row: {
          buffer_minutes: number
          color: string | null
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          is_active: boolean
          max_advance_days: number
          meeting_type: string
          min_notice_hours: number
          org_id: string
          slug: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          buffer_minutes?: number
          color?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          max_advance_days?: number
          meeting_type?: string
          min_notice_hours?: number
          org_id: string
          slug: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          buffer_minutes?: number
          color?: string | null
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          max_advance_days?: number
          meeting_type?: string
          min_notice_hours?: number
          org_id?: string
          slug?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_pages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_report_designs: {
        Row: {
          canvas: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          is_default: boolean
          is_industry: boolean
          name: string
          org_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          canvas?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          is_industry?: boolean
          name: string
          org_id?: string | null
          updated_at?: string
        }
        Update: {
          canvas?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          is_industry?: boolean
          name?: string
          org_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_report_designs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      bug_reports: {
        Row: {
          admin_description: string | null
          admin_notes: string | null
          admin_title: string | null
          beta_tester_id: string | null
          created_at: string
          current_page: string | null
          description: string
          estimated_fix_date: string | null
          id: string
          is_known_issue: boolean
          org_name: string | null
          parent_bug_id: string | null
          priority: string
          report_count: number
          screen_size: string | null
          screenshot_url: string | null
          status: string
          subject: string
          submitted_by: string | null
          type: string
          user_agent: string | null
          user_email: string | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          admin_description?: string | null
          admin_notes?: string | null
          admin_title?: string | null
          beta_tester_id?: string | null
          created_at?: string
          current_page?: string | null
          description: string
          estimated_fix_date?: string | null
          id?: string
          is_known_issue?: boolean
          org_name?: string | null
          parent_bug_id?: string | null
          priority?: string
          report_count?: number
          screen_size?: string | null
          screenshot_url?: string | null
          status?: string
          subject: string
          submitted_by?: string | null
          type?: string
          user_agent?: string | null
          user_email?: string | null
          user_name?: string | null
        }
        Update: {
          admin_description?: string | null
          admin_notes?: string | null
          admin_title?: string | null
          beta_tester_id?: string | null
          created_at?: string
          current_page?: string | null
          description?: string
          estimated_fix_date?: string | null
          id?: string
          is_known_issue?: boolean
          org_name?: string | null
          parent_bug_id?: string | null
          priority?: string
          report_count?: number
          screen_size?: string | null
          screenshot_url?: string | null
          status?: string
          subject?: string
          submitted_by?: string | null
          type?: string
          user_agent?: string | null
          user_email?: string | null
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bug_reports_beta_tester_id_fkey"
            columns: ["beta_tester_id"]
            isOneToOne: false
            referencedRelation: "beta_testers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bug_reports_parent_bug_id_fkey"
            columns: ["parent_bug_id"]
            isOneToOne: false
            referencedRelation: "bug_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_connections: {
        Row: {
          access_token: string | null
          account_email: string | null
          calendar_id: string | null
          created_at: string
          id: string
          is_active: boolean
          last_sync_at: string | null
          org_id: string
          provider: string
          refresh_token: string | null
          token_expires_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          account_email?: string | null
          calendar_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          last_sync_at?: string | null
          org_id: string
          provider: string
          refresh_token?: string | null
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string | null
          account_email?: string | null
          calendar_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          last_sync_at?: string | null
          org_id?: string
          provider?: string
          refresh_token?: string | null
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      call_log: {
        Row: {
          client_id: string | null
          created_at: string | null
          direction: string
          duration: number | null
          from_number: string | null
          id: string
          org_id: string
          status: string | null
          to_number: string
          twilio_sid: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string | null
          direction?: string
          duration?: number | null
          from_number?: string | null
          id?: string
          org_id: string
          status?: string | null
          to_number: string
          twilio_sid?: string | null
        }
        Update: {
          client_id?: string | null
          created_at?: string | null
          direction?: string
          duration?: number | null
          from_number?: string | null
          id?: string
          org_id?: string
          status?: string | null
          to_number?: string
          twilio_sid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "call_log_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_log_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ceremony_cue_sheet_items: {
        Row: {
          assigned_to: string | null
          created_at: string
          cue_type: string
          id: string
          notes: string | null
          org_id: string
          sort_order: number
          time_offset_seconds: number | null
          title: string
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          cue_type?: string
          id?: string
          notes?: string | null
          org_id: string
          sort_order?: number
          time_offset_seconds?: number | null
          title: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          cue_type?: string
          id?: string
          notes?: string | null
          org_id?: string
          sort_order?: number
          time_offset_seconds?: number | null
          title?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ceremony_cue_sheet_items_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      ceremony_script_revisions: {
        Row: {
          content_html: string | null
          created_at: string
          edited_by: string | null
          id: string
          org_id: string
          script_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          content_html?: string | null
          created_at?: string
          edited_by?: string | null
          id?: string
          org_id: string
          script_id: string
          version: number
        }
        Update: {
          content_html?: string | null
          created_at?: string
          edited_by?: string | null
          id?: string
          org_id?: string
          script_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "ceremony_script_revisions_script_id_fkey"
            columns: ["script_id"]
            isOneToOne: false
            referencedRelation: "ceremony_scripts"
            referencedColumns: ["id"]
          },
        ]
      }
      ceremony_scripts: {
        Row: {
          content_html: string | null
          content_text: string | null
          created_at: string
          id: string
          last_edited_by: string | null
          org_id: string
          trip_id: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          content_html?: string | null
          content_text?: string | null
          created_at?: string
          id?: string
          last_edited_by?: string | null
          org_id: string
          trip_id: string
          updated_at?: string
          version?: number
        }
        Update: {
          content_html?: string | null
          content_text?: string | null
          created_at?: string
          id?: string
          last_edited_by?: string | null
          org_id?: string
          trip_id?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "ceremony_scripts_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          client_id: string
          content: string
          created_at: string
          id: string
          read: boolean
          read_at: string | null
          sender_role: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          content: string
          created_at?: string
          id?: string
          read?: boolean
          read_at?: string | null
          sender_role: string
        }
        Update: {
          client_id?: string
          content?: string
          created_at?: string
          id?: string
          read?: boolean
          read_at?: string | null
          sender_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_presence: {
        Row: {
          id: string
          last_seen_at: string
          manual_status: string
          org_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          last_seen_at?: string
          manual_status?: string
          org_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          id?: string
          last_seen_at?: string
          manual_status?: string
          org_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      client_comments: {
        Row: {
          client_id: string
          comm_type: Database["public"]["Enums"]["comm_type"]
          content: string
          created_at: string
          file_name: string | null
          file_url: string | null
          id: string
          subject: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          comm_type?: Database["public"]["Enums"]["comm_type"]
          content: string
          created_at?: string
          file_name?: string | null
          file_url?: string | null
          id?: string
          subject?: string | null
          user_id: string
        }
        Update: {
          client_id?: string
          comm_type?: Database["public"]["Enums"]["comm_type"]
          content?: string
          created_at?: string
          file_name?: string | null
          file_url?: string | null
          id?: string
          subject?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_comments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_file_folders: {
        Row: {
          client_id: string
          created_at: string
          folder_id: string
          folder_name: string | null
          id: string
          org_id: string
          provider: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          folder_id: string
          folder_name?: string | null
          id?: string
          org_id: string
          provider?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          folder_id?: string
          folder_name?: string | null
          id?: string
          org_id?: string
          provider?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_file_folders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_file_folders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      client_types: {
        Row: {
          color: string
          created_at: string
          id: string
          key: string
          label: string
          org_id: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          key: string
          label: string
          org_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          key?: string
          label?: string
          org_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_types_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          card_brand: string | null
          card_last4: string | null
          client_type: string
          company_id: string | null
          company_name: string | null
          created_at: string
          email: string | null
          email_bounced_at: string | null
          email_status: string
          facebook: string | null
          first_name: string
          has_portal_access: boolean
          id: string
          instagram: string | null
          is_chat_guest: boolean
          is_read: boolean
          is_unsubscribed: boolean
          last_name: string | null
          linkedin: string | null
          location: string | null
          notes: string | null
          org_id: string | null
          owner_user_id: string | null
          phone: string | null
          phone_ext: string | null
          pipeline_stage_dates: Json | null
          pipeline_stage_id: string | null
          portal_invite_sent_at: string | null
          source: string | null
          stripe_customer_id: string | null
          tiktok: string | null
          updated_at: string
          user_id: string | null
          website: string | null
          x_handle: string | null
          xero_contact_id: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          card_brand?: string | null
          card_last4?: string | null
          client_type?: string
          company_id?: string | null
          company_name?: string | null
          created_at?: string
          email?: string | null
          email_bounced_at?: string | null
          email_status?: string
          facebook?: string | null
          first_name: string
          has_portal_access?: boolean
          id?: string
          instagram?: string | null
          is_chat_guest?: boolean
          is_read?: boolean
          is_unsubscribed?: boolean
          last_name?: string | null
          linkedin?: string | null
          location?: string | null
          notes?: string | null
          org_id?: string | null
          owner_user_id?: string | null
          phone?: string | null
          phone_ext?: string | null
          pipeline_stage_dates?: Json | null
          pipeline_stage_id?: string | null
          portal_invite_sent_at?: string | null
          source?: string | null
          stripe_customer_id?: string | null
          tiktok?: string | null
          updated_at?: string
          user_id?: string | null
          website?: string | null
          x_handle?: string | null
          xero_contact_id?: string | null
        }
        Update: {
          address?: string | null
          card_brand?: string | null
          card_last4?: string | null
          client_type?: string
          company_id?: string | null
          company_name?: string | null
          created_at?: string
          email?: string | null
          email_bounced_at?: string | null
          email_status?: string
          facebook?: string | null
          first_name?: string
          has_portal_access?: boolean
          id?: string
          instagram?: string | null
          is_chat_guest?: boolean
          is_read?: boolean
          is_unsubscribed?: boolean
          last_name?: string | null
          linkedin?: string | null
          location?: string | null
          notes?: string | null
          org_id?: string | null
          owner_user_id?: string | null
          phone?: string | null
          phone_ext?: string | null
          pipeline_stage_dates?: Json | null
          pipeline_stage_id?: string | null
          portal_invite_sent_at?: string | null
          source?: string | null
          stripe_customer_id?: string | null
          tiktok?: string | null
          updated_at?: string
          user_id?: string | null
          website?: string | null
          x_handle?: string | null
          xero_contact_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_pipeline_stage_id_fkey"
            columns: ["pipeline_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address: string | null
          created_at: string
          email: string | null
          id: string
          industry: string | null
          name: string
          notes: string | null
          org_id: string
          phone: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          industry?: string | null
          name: string
          notes?: string | null
          org_id: string
          phone?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          email?: string | null
          id?: string
          industry?: string | null
          name?: string
          notes?: string | null
          org_id?: string
          phone?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "companies_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      connected_email_accounts: {
        Row: {
          access_token: string
          account_id: string
          created_at: string
          delta_cursor: string | null
          display_name: string | null
          email_address: string | null
          id: string
          is_active: boolean
          last_folder_sync_at: string | null
          last_message_sync_at: string | null
          last_sent_pull_at: string | null
          last_sync_at: string | null
          needs_reauth: boolean
          provider_name: string
          refresh_token: string | null
          share_with_org: boolean
          sync_error: string | null
          sync_error_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          account_id: string
          created_at?: string
          delta_cursor?: string | null
          display_name?: string | null
          email_address?: string | null
          id?: string
          is_active?: boolean
          last_folder_sync_at?: string | null
          last_message_sync_at?: string | null
          last_sent_pull_at?: string | null
          last_sync_at?: string | null
          needs_reauth?: boolean
          provider_name: string
          refresh_token?: string | null
          share_with_org?: boolean
          sync_error?: string | null
          sync_error_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          account_id?: string
          created_at?: string
          delta_cursor?: string | null
          display_name?: string | null
          email_address?: string | null
          id?: string
          is_active?: boolean
          last_folder_sync_at?: string | null
          last_message_sync_at?: string | null
          last_sent_pull_at?: string | null
          last_sync_at?: string | null
          needs_reauth?: boolean
          provider_name?: string
          refresh_token?: string | null
          share_with_org?: boolean
          sync_error?: string | null
          sync_error_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      contact_tags: {
        Row: {
          client_id: string
          created_at: string
          id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          tag_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_tags_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_field_values: {
        Row: {
          created_at: string
          custom_field_id: string
          entity_id: string
          id: string
          updated_at: string
          value: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_field_id: string
          entity_id: string
          id?: string
          updated_at?: string
          value?: string | null
        }
        Update: {
          created_at?: string
          custom_field_id?: string
          entity_id?: string
          id?: string
          updated_at?: string
          value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "custom_field_values_custom_field_id_fkey"
            columns: ["custom_field_id"]
            isOneToOne: false
            referencedRelation: "custom_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_fields: {
        Row: {
          created_at: string
          entity_type: string
          field_group: string | null
          field_name: string
          field_options: Json | null
          field_type: string
          field_width: string
          id: string
          is_required: boolean
          org_id: string
          sort_order: number
          updated_at: string
          visibility_rule: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_type: string
          field_group?: string | null
          field_name: string
          field_options?: Json | null
          field_type: string
          field_width?: string
          id?: string
          is_required?: boolean
          org_id: string
          sort_order?: number
          updated_at?: string
          visibility_rule?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          entity_type?: string
          field_group?: string | null
          field_name?: string
          field_options?: Json | null
          field_type?: string
          field_width?: string
          id?: string
          is_required?: boolean
          org_id?: string
          sort_order?: number
          updated_at?: string
          visibility_rule?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "custom_fields_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_layouts: {
        Row: {
          created_at: string
          id: string
          layout: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          layout?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          layout?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      dj_emcee_entries: {
        Row: {
          announcement_cue: string | null
          block_id: string | null
          created_at: string
          id: string
          is_key_phrase: boolean
          org_id: string | null
          person_name: string
          phonetic: string | null
          sort_order: number
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          announcement_cue?: string | null
          block_id?: string | null
          created_at?: string
          id?: string
          is_key_phrase?: boolean
          org_id?: string | null
          person_name: string
          phonetic?: string | null
          sort_order?: number
          trip_id: string
          updated_at?: string
        }
        Update: {
          announcement_cue?: string | null
          block_id?: string | null
          created_at?: string
          id?: string
          is_key_phrase?: boolean
          org_id?: string | null
          person_name?: string
          phonetic?: string | null
          sort_order?: number
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dj_emcee_entries_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "itinerary_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dj_emcee_entries_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dj_emcee_entries_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      dj_music_tracks: {
        Row: {
          artist: string | null
          category: string
          created_at: string
          genre_tag: string | null
          id: string
          notes: string | null
          org_id: string | null
          sort_order: number
          title: string
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          artist?: string | null
          category?: string
          created_at?: string
          genre_tag?: string | null
          id?: string
          notes?: string | null
          org_id?: string | null
          sort_order?: number
          title: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          artist?: string | null
          category?: string
          created_at?: string
          genre_tag?: string | null
          id?: string
          notes?: string | null
          org_id?: string | null
          sort_order?: number
          title?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dj_music_tracks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dj_music_tracks_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      dj_performance_cues: {
        Row: {
          block_id: string | null
          created_at: string
          cue_type: string
          description: string | null
          id: string
          linked_song: string | null
          org_id: string | null
          song_start_time: string | null
          sort_order: number
          title: string
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          block_id?: string | null
          created_at?: string
          cue_type?: string
          description?: string | null
          id?: string
          linked_song?: string | null
          org_id?: string | null
          song_start_time?: string | null
          sort_order?: number
          title: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          block_id?: string | null
          created_at?: string
          cue_type?: string
          description?: string | null
          id?: string
          linked_song?: string | null
          org_id?: string | null
          song_start_time?: string | null
          sort_order?: number
          title?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dj_performance_cues_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "itinerary_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dj_performance_cues_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dj_performance_cues_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      dj_technical_rider: {
        Row: {
          created_at: string
          db_limit: number | null
          hard_stop_time: string | null
          id: string
          load_in_access: string | null
          org_id: string | null
          power_source_notes: string | null
          rig_configuration: string
          sound_restriction_notes: string | null
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          db_limit?: number | null
          hard_stop_time?: string | null
          id?: string
          load_in_access?: string | null
          org_id?: string | null
          power_source_notes?: string | null
          rig_configuration?: string
          sound_restriction_notes?: string | null
          trip_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          db_limit?: number | null
          hard_stop_time?: string | null
          id?: string
          load_in_access?: string | null
          org_id?: string | null
          power_source_notes?: string | null
          rig_configuration?: string
          sound_restriction_notes?: string | null
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dj_technical_rider_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dj_technical_rider_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      dropbox_connections: {
        Row: {
          access_token: string
          connected_email: string | null
          created_at: string
          id: string
          org_id: string
          refresh_token: string
          token_expires_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          connected_email?: string | null
          created_at?: string
          id?: string
          org_id: string
          refresh_token: string
          token_expires_at?: string
          updated_at?: string
        }
        Update: {
          access_token?: string
          connected_email?: string | null
          created_at?: string
          id?: string
          org_id?: string
          refresh_token?: string
          token_expires_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dropbox_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_batch_recipients: {
        Row: {
          batch_id: string
          client_id: string | null
          created_at: string
          email: string
          email_id: string | null
          error: string | null
          id: string
          org_id: string
          sent_at: string | null
          sort_order: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          client_id?: string | null
          created_at?: string
          email: string
          email_id?: string | null
          error?: string | null
          id?: string
          org_id: string
          sent_at?: string | null
          sort_order?: number
          status?: string
          updated_at?: string
        }
        Update: {
          batch_id?: string
          client_id?: string | null
          created_at?: string
          email?: string
          email_id?: string | null
          error?: string | null
          id?: string
          org_id?: string
          sent_at?: string | null
          sort_order?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_batch_recipients_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "email_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_batch_recipients_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_batch_recipients_email_id_fkey"
            columns: ["email_id"]
            isOneToOne: false
            referencedRelation: "emails"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_batch_recipients_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_batches: {
        Row: {
          body: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          id: string
          org_id: string
          preview_text: string | null
          sender_user_id: string | null
          sent_count: number
          status: string
          subject: string
          throttle_hours: number | null
          total_count: number
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          id?: string
          org_id: string
          preview_text?: string | null
          sender_user_id?: string | null
          sent_count?: number
          status?: string
          subject?: string
          throttle_hours?: number | null
          total_count?: number
        }
        Update: {
          body?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          id?: string
          org_id?: string
          preview_text?: string | null
          sender_user_id?: string | null
          sent_count?: number
          status?: string
          subject?: string
          throttle_hours?: number | null
          total_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "email_batches_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_click_events: {
        Row: {
          clicked_at: string
          clicked_url: string
          created_at: string
          email_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          clicked_at?: string
          clicked_url: string
          created_at?: string
          email_id: string
          id?: string
        }
        Update: {
          clicked_at?: string
          clicked_url?: string
          created_at?: string
          email_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_click_events_email_id_fkey"
            columns: ["email_id"]
            isOneToOne: false
            referencedRelation: "emails"
            referencedColumns: ["id"]
          },
        ]
      }
      email_folders: {
        Row: {
          account_id: string
          attributes: NonNullable<Json>
          color: string | null
          created_at: string
          display_name: string | null
          id: string
          is_system: boolean
          name: string
          parent_id: string | null
          provider_folder_id: string
          total_count: number
          type: string
          unread_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          attributes?: NonNullable<Json>
          color?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          is_system?: boolean
          name: string
          parent_id?: string | null
          provider_folder_id: string
          total_count?: number
          type?: string
          unread_count?: number
          updated_at?: string
        }
        Update: {
          account_id?: string
          attributes?: NonNullable<Json>
          color?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          is_system?: boolean
          name?: string
          parent_id?: string | null
          provider_folder_id?: string
          total_count?: number
          type?: string
          unread_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_folders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "connected_email_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_folders_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "email_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      email_link_tags: {
        Row: {
          created_at: string
          email_id: string
          id: string
          tag_id: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_id: string
          id?: string
          tag_id: string
          url: string
        }
        Update: {
          created_at?: string
          email_id?: string
          id?: string
          tag_id?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_link_tags_email_id_fkey"
            columns: ["email_id"]
            isOneToOne: false
            referencedRelation: "emails"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_link_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      email_message_folders: {
        Row: {
          created_at: string
          email_id: string
          folder_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_id: string
          folder_id: string
        }
        Update: {
          created_at?: string
          email_id?: string
          folder_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_message_folders_email_id_fkey"
            columns: ["email_id"]
            isOneToOne: false
            referencedRelation: "emails"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_message_folders_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "email_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      email_pending_actions: {
        Row: {
          account_id: string
          action: string
          attempts: number
          created_at: string
          email_id: string | null
          external_message_id: string | null
          id: string
          last_error: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          action: string
          attempts?: number
          created_at?: string
          email_id?: string | null
          external_message_id?: string | null
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
        }
        Update: {
          account_id?: string
          action?: string
          attempts?: number
          created_at?: string
          email_id?: string | null
          external_message_id?: string | null
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_pending_actions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "connected_email_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_pending_actions_email_id_fkey"
            columns: ["email_id"]
            isOneToOne: false
            referencedRelation: "emails"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_tags: {
        Row: {
          created_at: string
          email_id: string
          id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_id: string
          id?: string
          tag_id: string
        }
        Update: {
          created_at?: string
          email_id?: string
          id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_tags_email_id_fkey"
            columns: ["email_id"]
            isOneToOne: false
            referencedRelation: "emails"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          org_id: string | null
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          org_id?: string | null
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          org_id?: string | null
          token?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_unsubscribe_tokens_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      emails: {
        Row: {
          account_id: string | null
          batch_id: string | null
          bcc: string | null
          body: string | null
          bounce_reason: string | null
          bounce_type: string | null
          bounced_at: string | null
          cc: string | null
          clicks_count: number
          client_id: string | null
          created_at: string
          direction: string
          external_message_id: string | null
          id: string
          is_archived: boolean
          is_draft: boolean
          is_read: boolean
          is_starred: boolean
          is_trashed: boolean
          last_clicked_at: string | null
          last_opened_at: string | null
          opens_count: number
          provider_updated_at: string | null
          received_at: string | null
          recipient: string
          send_status: string
          sender: string
          sent_at: string | null
          subject: string | null
          sync_version: number
          thread_id: string | null
          trip_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          batch_id?: string | null
          bcc?: string | null
          body?: string | null
          bounce_reason?: string | null
          bounce_type?: string | null
          bounced_at?: string | null
          cc?: string | null
          clicks_count?: number
          client_id?: string | null
          created_at?: string
          direction?: string
          external_message_id?: string | null
          id?: string
          is_archived?: boolean
          is_draft?: boolean
          is_read?: boolean
          is_starred?: boolean
          is_trashed?: boolean
          last_clicked_at?: string | null
          last_opened_at?: string | null
          opens_count?: number
          provider_updated_at?: string | null
          received_at?: string | null
          recipient: string
          send_status?: string
          sender: string
          sent_at?: string | null
          subject?: string | null
          sync_version?: number
          thread_id?: string | null
          trip_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          batch_id?: string | null
          bcc?: string | null
          body?: string | null
          bounce_reason?: string | null
          bounce_type?: string | null
          bounced_at?: string | null
          cc?: string | null
          clicks_count?: number
          client_id?: string | null
          created_at?: string
          direction?: string
          external_message_id?: string | null
          id?: string
          is_archived?: boolean
          is_draft?: boolean
          is_read?: boolean
          is_starred?: boolean
          is_trashed?: boolean
          last_clicked_at?: string | null
          last_opened_at?: string | null
          opens_count?: number
          provider_updated_at?: string | null
          received_at?: string | null
          recipient?: string
          send_status?: string
          sender?: string
          sent_at?: string | null
          subject?: string | null
          sync_version?: number
          thread_id?: string | null
          trip_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "emails_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "connected_email_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emails_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "email_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emails_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emails_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      event_budget_categories: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          name: string
          org_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          org_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          org_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      event_guest_fields: {
        Row: {
          created_at: string
          event_id: string
          field_name: string
          field_options: Json | null
          field_type: string
          id: string
          org_id: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          field_name: string
          field_options?: Json | null
          field_type?: string
          id?: string
          org_id?: string | null
          sort_order?: number
        }
        Update: {
          created_at?: string
          event_id?: string
          field_name?: string
          field_options?: Json | null
          field_type?: string
          id?: string
          org_id?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "event_guest_fields_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_guest_fields_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      event_guests: {
        Row: {
          category: string
          created_at: string
          custom_fields: Json | null
          email: string | null
          event_id: string
          id: string
          invited_by_id: string | null
          mailing_address: string | null
          max_party_size: number | null
          name: string
          notes: string | null
          org_id: string | null
          party_members: NonNullable<Json>
          party_size: number
          phone: string | null
          plus_one_allowed: boolean
          plus_one_id: string | null
          plus_one_name: string | null
          seat_index: number | null
          status: string
          table_assignment_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          custom_fields?: Json | null
          email?: string | null
          event_id: string
          id?: string
          invited_by_id?: string | null
          mailing_address?: string | null
          max_party_size?: number | null
          name: string
          notes?: string | null
          org_id?: string | null
          party_members?: NonNullable<Json>
          party_size?: number
          phone?: string | null
          plus_one_allowed?: boolean
          plus_one_id?: string | null
          plus_one_name?: string | null
          seat_index?: number | null
          status?: string
          table_assignment_id?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          custom_fields?: Json | null
          email?: string | null
          event_id?: string
          id?: string
          invited_by_id?: string | null
          mailing_address?: string | null
          max_party_size?: number | null
          name?: string
          notes?: string | null
          org_id?: string | null
          party_members?: NonNullable<Json>
          party_size?: number
          phone?: string | null
          plus_one_allowed?: boolean
          plus_one_id?: string | null
          plus_one_name?: string | null
          seat_index?: number | null
          status?: string
          table_assignment_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_guests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_guests_invited_by_id_fkey"
            columns: ["invited_by_id"]
            isOneToOne: false
            referencedRelation: "event_guests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_guests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_guests_plus_one_id_fkey"
            columns: ["plus_one_id"]
            isOneToOne: false
            referencedRelation: "event_guests"
            referencedColumns: ["id"]
          },
        ]
      }
      event_sessions: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          end_time: string | null
          id: string
          location: string | null
          notes: string | null
          org_id: string | null
          session_date: string | null
          session_type: string
          start_time: string | null
          status: string
          title: string
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          end_time?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          org_id?: string | null
          session_date?: string | null
          session_type?: string
          start_time?: string | null
          status?: string
          title: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          end_time?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          org_id?: string | null
          session_date?: string | null
          session_type?: string
          start_time?: string | null
          status?: string
          title?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_sessions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_sessions_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      event_task_template_items: {
        Row: {
          assignee_label: string
          category: string
          created_at: string
          days_before_event: number
          description: string | null
          id: string
          priority: string
          relative_to: string
          sort_order: number
          template_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assignee_label?: string
          category?: string
          created_at?: string
          days_before_event?: number
          description?: string | null
          id?: string
          priority?: string
          relative_to?: string
          sort_order?: number
          template_id: string
          title: string
        }
        Update: {
          assignee_label?: string
          category?: string
          created_at?: string
          days_before_event?: number
          description?: string | null
          id?: string
          priority?: string
          relative_to?: string
          sort_order?: number
          template_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_task_template_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "event_task_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      event_task_templates: {
        Row: {
          created_at: string
          id: string
          name: string
          org_id: string | null
          partner_id: string | null
          updated_at: string
          visible_to_all: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          org_id?: string | null
          partner_id?: string | null
          updated_at?: string
          visible_to_all?: boolean
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          org_id?: string | null
          partner_id?: string | null
          updated_at?: string
          visible_to_all?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "event_task_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_task_templates_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      event_todo_notes: {
        Row: {
          content: string
          created_at: string
          id: string
          org_id: string
          todo_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          org_id: string
          todo_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          org_id?: string
          todo_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_todo_notes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_todo_notes_todo_id_fkey"
            columns: ["todo_id"]
            isOneToOne: false
            referencedRelation: "event_todos"
            referencedColumns: ["id"]
          },
        ]
      }
      event_todos: {
        Row: {
          assigned_client_id: string | null
          assigned_type: string
          assigned_vendor_id: string | null
          category: string
          completed_at: string | null
          created_at: string
          created_by: string
          description: string | null
          due_date: string | null
          id: string
          org_id: string
          priority: string
          status: string
          title: string
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_client_id?: string | null
          assigned_type?: string
          assigned_vendor_id?: string | null
          category?: string
          completed_at?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          due_date?: string | null
          id?: string
          org_id: string
          priority?: string
          status?: string
          title: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          assigned_client_id?: string | null
          assigned_type?: string
          assigned_vendor_id?: string | null
          category?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          due_date?: string | null
          id?: string
          org_id?: string
          priority?: string
          status?: string
          title?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_todos_assigned_client_id_fkey"
            columns: ["assigned_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_todos_assigned_vendor_id_fkey"
            columns: ["assigned_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_todos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_todos_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      event_types: {
        Row: {
          color: string
          created_at: string
          icon: string | null
          id: string
          name: string
          org_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          icon?: string | null
          id?: string
          name: string
          org_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          icon?: string | null
          id?: string
          name?: string
          org_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_types_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      excluded_ips: {
        Row: {
          created_at: string
          created_by: string
          id: string
          ip_address: string
          label: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          ip_address: string
          label?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          ip_address?: string
          label?: string | null
        }
        Relationships: []
      }
      expense_categories: {
        Row: {
          color: string
          created_at: string
          icon: string | null
          id: string
          is_default: boolean
          name: string
          org_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          icon?: string | null
          id?: string
          is_default?: boolean
          name: string
          org_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          icon?: string | null
          id?: string
          is_default?: boolean
          name?: string
          org_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_categories_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category_id: string | null
          created_at: string
          created_by: string
          currency: string
          description: string
          expense_date: string
          id: string
          is_tax_deductible: boolean
          notes: string | null
          org_id: string
          receipt_file_name: string | null
          receipt_url: string | null
          tax_amount: number | null
          trip_id: string | null
          updated_at: string
          vendor_name: string | null
          xero_id: string | null
          xero_source: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          category_id?: string | null
          created_at?: string
          created_by: string
          currency?: string
          description: string
          expense_date?: string
          id?: string
          is_tax_deductible?: boolean
          notes?: string | null
          org_id: string
          receipt_file_name?: string | null
          receipt_url?: string | null
          tax_amount?: number | null
          trip_id?: string | null
          updated_at?: string
          vendor_name?: string | null
          xero_id?: string | null
          xero_source?: string | null
        }
        Update: {
          amount?: number
          category_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          description?: string
          expense_date?: string
          id?: string
          is_tax_deductible?: boolean
          notes?: string | null
          org_id?: string
          receipt_file_name?: string | null
          receipt_url?: string | null
          tax_amount?: number | null
          trip_id?: string | null
          updated_at?: string
          vendor_name?: string | null
          xero_id?: string | null
          xero_source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "expense_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      field_mappings: {
        Row: {
          created_at: string
          eventquo_field: string
          external_label: string
          form_source_id: string
          id: string
          org_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          eventquo_field: string
          external_label: string
          form_source_id: string
          id?: string
          org_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          eventquo_field?: string
          external_label?: string
          form_source_id?: string
          id?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_mappings_form_source_id_fkey"
            columns: ["form_source_id"]
            isOneToOne: false
            referencedRelation: "form_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_mappings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      file_visibility: {
        Row: {
          client_id: string | null
          created_at: string
          file_name: string | null
          id: string
          is_client_visible: boolean
          mime_type: string | null
          org_id: string
          provider: string
          provider_file_id: string
          trip_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          file_name?: string | null
          id?: string
          is_client_visible?: boolean
          mime_type?: string | null
          org_id: string
          provider: string
          provider_file_id: string
          trip_id?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          file_name?: string | null
          id?: string
          is_client_visible?: boolean
          mime_type?: string | null
          org_id?: string
          provider?: string
          provider_file_id?: string
          trip_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "file_visibility_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "file_visibility_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_enrollments: {
        Row: {
          created_at: string | null
          entity_id: string
          entity_type: Database["public"]["Enums"]["flow_trigger_entity"]
          exit_reason: string | null
          flow_id: string
          id: string
          status: Database["public"]["Enums"]["flow_enrollment_status"]
          trigger_date: string | null
          triggered_at: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          entity_id: string
          entity_type: Database["public"]["Enums"]["flow_trigger_entity"]
          exit_reason?: string | null
          flow_id: string
          id?: string
          status?: Database["public"]["Enums"]["flow_enrollment_status"]
          trigger_date?: string | null
          triggered_at?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          entity_id?: string
          entity_type?: Database["public"]["Enums"]["flow_trigger_entity"]
          exit_reason?: string | null
          flow_id?: string
          id?: string
          status?: Database["public"]["Enums"]["flow_enrollment_status"]
          trigger_date?: string | null
          triggered_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "flow_enrollments_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: false
            referencedRelation: "flows"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_step_runs: {
        Row: {
          completed_at: string | null
          created_at: string | null
          created_todo_id: string | null
          enrollment_id: string
          error_message: string | null
          id: string
          scheduled_at: string
          status: Database["public"]["Enums"]["flow_step_run_status"]
          step_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string | null
          created_todo_id?: string | null
          enrollment_id: string
          error_message?: string | null
          id?: string
          scheduled_at: string
          status?: Database["public"]["Enums"]["flow_step_run_status"]
          step_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string | null
          created_todo_id?: string | null
          enrollment_id?: string
          error_message?: string | null
          id?: string
          scheduled_at?: string
          status?: Database["public"]["Enums"]["flow_step_run_status"]
          step_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flow_step_runs_created_todo_id_fkey"
            columns: ["created_todo_id"]
            isOneToOne: false
            referencedRelation: "todos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flow_step_runs_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "flow_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flow_step_runs_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "flow_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_steps: {
        Row: {
          action_type: Database["public"]["Enums"]["flow_action_type"]
          body: string | null
          conditions: Json | null
          created_at: string | null
          delay_days: number
          delay_time: string | null
          flow_id: string
          id: string
          is_batch: boolean
          name: string
          schedule_type: string
          scheduled_date: string | null
          sort_order: number
          status: Database["public"]["Enums"]["flow_status"]
          subject: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          action_type: Database["public"]["Enums"]["flow_action_type"]
          body?: string | null
          conditions?: Json | null
          created_at?: string | null
          delay_days?: number
          delay_time?: string | null
          flow_id: string
          id?: string
          is_batch?: boolean
          name: string
          schedule_type?: string
          scheduled_date?: string | null
          sort_order?: number
          status?: Database["public"]["Enums"]["flow_status"]
          subject?: string | null
          updated_at?: string | null
        }
        Update: {
          action_type?: Database["public"]["Enums"]["flow_action_type"]
          body?: string | null
          conditions?: Json | null
          created_at?: string | null
          delay_days?: number
          delay_time?: string | null
          flow_id?: string
          id?: string
          is_batch?: boolean
          name?: string
          schedule_type?: string
          scheduled_date?: string | null
          sort_order?: number
          status?: Database["public"]["Enums"]["flow_status"]
          subject?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "flow_steps_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: false
            referencedRelation: "flows"
            referencedColumns: ["id"]
          },
        ]
      }
      flows: {
        Row: {
          conditions: Json | null
          contact_count: number | null
          created_at: string | null
          description: string | null
          id: string
          name: string
          org_id: string
          status: Database["public"]["Enums"]["flow_status"]
          trigger_entity: Database["public"]["Enums"]["flow_trigger_entity"]
          trigger_event: Database["public"]["Enums"]["flow_trigger_event"]
          trigger_type: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          conditions?: Json | null
          contact_count?: number | null
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          org_id: string
          status?: Database["public"]["Enums"]["flow_status"]
          trigger_entity: Database["public"]["Enums"]["flow_trigger_entity"]
          trigger_event: Database["public"]["Enums"]["flow_trigger_event"]
          trigger_type?: string | null
          updated_at?: string | null
        }
        Update: {
          conditions?: Json | null
          contact_count?: number | null
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          org_id?: string
          status?: Database["public"]["Enums"]["flow_status"]
          trigger_entity?: Database["public"]["Enums"]["flow_trigger_entity"]
          trigger_event?: Database["public"]["Enums"]["flow_trigger_event"]
          trigger_type?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      form_attempts: {
        Row: {
          created_at: string
          error_message: string | null
          form_data: Json | null
          form_name: string
          id: string
          page_url: string | null
          status: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          form_data?: Json | null
          form_name: string
          id?: string
          page_url?: string | null
          status?: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          error_message?: string | null
          form_data?: Json | null
          form_name?: string
          id?: string
          page_url?: string | null
          status?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      form_sources: {
        Row: {
          auto_tag_ids: string[]
          created_at: string
          id: string
          is_default: boolean
          match_sender: string | null
          name: string
          org_id: string
          source_value: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_tag_ids?: string[]
          created_at?: string
          id?: string
          is_default?: boolean
          match_sender?: string | null
          name: string
          org_id: string
          source_value?: string | null
          updated_at?: string
        }
        Update: {
          auto_tag_ids?: string[]
          created_at?: string
          id?: string
          is_default?: boolean
          match_sender?: string | null
          name?: string
          org_id?: string
          source_value?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_sources_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      form_submissions: {
        Row: {
          client_id: string | null
          created_at: string
          data: NonNullable<Json>
          external_source_email: string | null
          form_id: string
          id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          external_source_email?: string | null
          form_id: string
          id?: string
          source?: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          external_source_email?: string | null
          form_id?: string
          id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_submissions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_submissions_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
        ]
      }
      forms: {
        Row: {
          background_color: string | null
          border_radius: number | null
          brand_color: string | null
          button_color: string | null
          button_hover_animation: string | null
          button_icon: string | null
          button_style: string | null
          created_at: string
          description: string | null
          fields: NonNullable<Json>
          font_family: string | null
          form_border_color: string | null
          form_border_width: number | null
          form_max_width: number
          form_padding: number | null
          form_type: string
          form_width_type: string
          id: string
          input_border_radius: number | null
          input_size: string
          is_active: boolean
          label_style: string | null
          name: string
          org_id: string | null
          required_respondents: string
          show_top_bar: boolean | null
          submit_button_text: string
          success_message: string
          transparent_background: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          background_color?: string | null
          border_radius?: number | null
          brand_color?: string | null
          button_color?: string | null
          button_hover_animation?: string | null
          button_icon?: string | null
          button_style?: string | null
          created_at?: string
          description?: string | null
          fields?: NonNullable<Json>
          font_family?: string | null
          form_border_color?: string | null
          form_border_width?: number | null
          form_max_width?: number
          form_padding?: number | null
          form_type?: string
          form_width_type?: string
          id?: string
          input_border_radius?: number | null
          input_size?: string
          is_active?: boolean
          label_style?: string | null
          name: string
          org_id?: string | null
          required_respondents?: string
          show_top_bar?: boolean | null
          submit_button_text?: string
          success_message?: string
          transparent_background?: boolean
          updated_at?: string
        }
        Update: {
          background_color?: string | null
          border_radius?: number | null
          brand_color?: string | null
          button_color?: string | null
          button_hover_animation?: string | null
          button_icon?: string | null
          button_style?: string | null
          created_at?: string
          description?: string | null
          fields?: NonNullable<Json>
          font_family?: string | null
          form_border_color?: string | null
          form_border_width?: number | null
          form_max_width?: number
          form_padding?: number | null
          form_type?: string
          form_width_type?: string
          id?: string
          input_border_radius?: number | null
          input_size?: string
          is_active?: boolean
          label_style?: string | null
          name?: string
          org_id?: string | null
          required_respondents?: string
          show_top_bar?: boolean | null
          submit_button_text?: string
          success_message?: string
          transparent_background?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "forms_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      gallery_favorites: {
        Row: {
          created_at: string
          file_id: string
          id: string
          org_id: string
          trip_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_id: string
          id?: string
          org_id: string
          trip_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          file_id?: string
          id?: string
          org_id?: string
          trip_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gallery_favorites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_favorites_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      gallery_folders: {
        Row: {
          cover_url: string | null
          created_at: string
          folder_id: string
          folder_name: string | null
          id: string
          org_id: string
          provider: string
          subfolder_covers: Json | null
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_url?: string | null
          created_at?: string
          folder_id: string
          folder_name?: string | null
          id?: string
          org_id: string
          provider?: string
          subfolder_covers?: Json | null
          trip_id: string
          updated_at?: string
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          folder_id?: string
          folder_name?: string | null
          id?: string
          org_id?: string
          provider?: string
          subfolder_covers?: Json | null
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gallery_folders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_folders_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      google_drive_connections: {
        Row: {
          access_token: string
          connected_email: string | null
          created_at: string
          id: string
          org_id: string
          refresh_token: string
          templates_folder_id: string | null
          token_expires_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          connected_email?: string | null
          created_at?: string
          id?: string
          org_id: string
          refresh_token: string
          templates_folder_id?: string | null
          token_expires_at: string
          updated_at?: string
        }
        Update: {
          access_token?: string
          connected_email?: string | null
          created_at?: string
          id?: string
          org_id?: string
          refresh_token?: string
          templates_folder_id?: string | null
          token_expires_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_drive_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      help_articles: {
        Row: {
          body: string
          category_id: string | null
          created_at: string
          created_by: string | null
          excerpt: string | null
          id: string
          is_published: boolean
          slug: string
          sort_order: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          excerpt?: string | null
          id?: string
          is_published?: boolean
          slug: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          excerpt?: string | null
          id?: string
          is_published?: boolean
          slug?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "help_articles_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "help_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      help_categories: {
        Row: {
          created_at: string
          description: string | null
          icon: string | null
          id: string
          name: string
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          name: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          name?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      hidden_stripe_invoices: {
        Row: {
          hidden_at: string
          hidden_by: string
          id: string
          org_id: string
          stripe_customer_id: string | null
          stripe_invoice_id: string
        }
        ComputedFields: never
        Insert: {
          hidden_at?: string
          hidden_by: string
          id?: string
          org_id: string
          stripe_customer_id?: string | null
          stripe_invoice_id: string
        }
        Update: {
          hidden_at?: string
          hidden_by?: string
          id?: string
          org_id?: string
          stripe_customer_id?: string | null
          stripe_invoice_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hidden_stripe_invoices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_line_items: {
        Row: {
          created_at: string
          description: string | null
          has_quantity: boolean
          id: string
          image_url: string | null
          is_active: boolean
          is_popular: boolean | null
          item_type: string
          label: string
          org_id: string
          price: number
          show_on_itinerary: boolean | null
          sort_order: number
          suggested_slot: string | null
          teaser_text: string | null
          unit_label: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          has_quantity?: boolean
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_popular?: boolean | null
          item_type?: string
          label: string
          org_id: string
          price?: number
          show_on_itinerary?: boolean | null
          sort_order?: number
          suggested_slot?: string | null
          teaser_text?: string | null
          unit_label?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          has_quantity?: boolean
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_popular?: boolean | null
          item_type?: string
          label?: string
          org_id?: string
          price?: number
          show_on_itinerary?: boolean | null
          sort_order?: number
          suggested_slot?: string | null
          teaser_text?: string | null
          unit_label?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_line_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_activity: {
        Row: {
          action: string
          actor_role: string
          block_event_id: string | null
          block_id: string | null
          created_at: string
          id: string
          ms_spent: number
          org_id: string
          payload: NonNullable<Json>
          trip_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_role?: string
          block_event_id?: string | null
          block_id?: string | null
          created_at?: string
          id?: string
          ms_spent?: number
          org_id: string
          payload?: NonNullable<Json>
          trip_id: string
          user_id?: string | null
        }
        Update: {
          action?: string
          actor_role?: string
          block_event_id?: string | null
          block_id?: string | null
          created_at?: string
          id?: string
          ms_spent?: number
          org_id?: string
          payload?: NonNullable<Json>
          trip_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_activity_block_event_id_fkey"
            columns: ["block_event_id"]
            isOneToOne: false
            referencedRelation: "block_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_activity_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "itinerary_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_activity_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_activity_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_blocks: {
        Row: {
          client_editable: boolean
          client_visible: boolean
          created_at: string
          end_time: string | null
          id: string
          internal_notes: string | null
          item_date: string | null
          location_name: string | null
          location_vendor_id: string | null
          sort_order: number
          start_time: string | null
          status: string
          title: string
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_editable?: boolean
          client_visible?: boolean
          created_at?: string
          end_time?: string | null
          id?: string
          internal_notes?: string | null
          item_date?: string | null
          location_name?: string | null
          location_vendor_id?: string | null
          sort_order?: number
          start_time?: string | null
          status?: string
          title: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          client_editable?: boolean
          client_visible?: boolean
          created_at?: string
          end_time?: string | null
          id?: string
          internal_notes?: string | null
          item_date?: string | null
          location_name?: string | null
          location_vendor_id?: string | null
          sort_order?: number
          start_time?: string | null
          status?: string
          title?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_blocks_location_vendor_id_fkey"
            columns: ["location_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_blocks_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_designs: {
        Row: {
          canvas: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          is_default: boolean
          is_industry: boolean
          name: string
          org_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          canvas?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          is_industry?: boolean
          name: string
          org_id?: string | null
          updated_at?: string
        }
        Update: {
          canvas?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          is_industry?: boolean
          name?: string
          org_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_designs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_event_comments: {
        Row: {
          author_id: string | null
          author_name: string | null
          author_role: string
          block_event_id: string | null
          block_id: string | null
          body: string
          created_at: string
          id: string
          org_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          author_name?: string | null
          author_role?: string
          block_event_id?: string | null
          block_id?: string | null
          body: string
          created_at?: string
          id?: string
          org_id: string
          trip_id: string
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          author_role?: string
          block_event_id?: string | null
          block_id?: string | null
          body?: string
          created_at?: string
          id?: string
          org_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_event_comments_block_event_id_fkey"
            columns: ["block_event_id"]
            isOneToOne: false
            referencedRelation: "block_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_event_comments_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "itinerary_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_event_comments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_event_comments_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_item_communications: {
        Row: {
          comm_date: string
          comm_type: Database["public"]["Enums"]["comm_type"]
          created_at: string
          id: string
          item_id: string
          notes: string | null
          subject: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comm_date?: string
          comm_type?: Database["public"]["Enums"]["comm_type"]
          created_at?: string
          id?: string
          item_id: string
          notes?: string | null
          subject?: string | null
          user_id: string
        }
        Update: {
          comm_date?: string
          comm_type?: Database["public"]["Enums"]["comm_type"]
          created_at?: string
          id?: string
          item_id?: string
          notes?: string | null
          subject?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_item_communications_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "itinerary_items"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_item_notes: {
        Row: {
          content: string
          created_at: string
          file_name: string | null
          file_url: string | null
          id: string
          item_id: string
          note_type: Database["public"]["Enums"]["item_note_type"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          file_name?: string | null
          file_url?: string | null
          id?: string
          item_id: string
          note_type?: Database["public"]["Enums"]["item_note_type"]
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          file_name?: string | null
          file_url?: string | null
          id?: string
          item_id?: string
          note_type?: Database["public"]["Enums"]["item_note_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_item_notes_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "itinerary_items"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_items: {
        Row: {
          category: Database["public"]["Enums"]["itinerary_category"]
          confirmation_number: string | null
          cost: number | null
          created_at: string
          description: string | null
          end_time: string | null
          id: string
          item_date: string | null
          location_address: string | null
          location_lat: number | null
          location_lng: number | null
          location_name: string | null
          markup_amount: number | null
          markup_applied: boolean
          markup_charged_at: string | null
          markup_stripe_charge_id: string | null
          notes: string | null
          sort_order: number
          start_time: string | null
          title: string
          trip_id: string
          updated_at: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["itinerary_category"]
          confirmation_number?: string | null
          cost?: number | null
          created_at?: string
          description?: string | null
          end_time?: string | null
          id?: string
          item_date?: string | null
          location_address?: string | null
          location_lat?: number | null
          location_lng?: number | null
          location_name?: string | null
          markup_amount?: number | null
          markup_applied?: boolean
          markup_charged_at?: string | null
          markup_stripe_charge_id?: string | null
          notes?: string | null
          sort_order?: number
          start_time?: string | null
          title: string
          trip_id: string
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          category?: Database["public"]["Enums"]["itinerary_category"]
          confirmation_number?: string | null
          cost?: number | null
          created_at?: string
          description?: string | null
          end_time?: string | null
          id?: string
          item_date?: string | null
          location_address?: string | null
          location_lat?: number | null
          location_lng?: number | null
          location_name?: string | null
          markup_amount?: number | null
          markup_applied?: boolean
          markup_charged_at?: string | null
          markup_stripe_charge_id?: string | null
          notes?: string | null
          sort_order?: number
          start_time?: string | null
          title?: string
          trip_id?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_items_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_items_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_label_groups: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          org_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          org_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_label_groups_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_labels: {
        Row: {
          color: string
          created_at: string
          group_id: string | null
          id: string
          name: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          group_id?: string | null
          id?: string
          name: string
          org_id: string
        }
        Update: {
          color?: string
          created_at?: string
          group_id?: string | null
          id?: string
          name?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_labels_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "itinerary_label_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_labels_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_reminders: {
        Row: {
          block_event_id: string | null
          block_id: string | null
          channel: string
          created_at: string
          id: string
          is_active: boolean
          last_sent_at: string | null
          offset_minutes: number
          org_id: string
          recipients: NonNullable<Json>
          template: string | null
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          block_event_id?: string | null
          block_id?: string | null
          channel: string
          created_at?: string
          id?: string
          is_active?: boolean
          last_sent_at?: string | null
          offset_minutes?: number
          org_id: string
          recipients?: NonNullable<Json>
          template?: string | null
          trip_id: string
          updated_at?: string
        }
        Update: {
          block_event_id?: string | null
          block_id?: string | null
          channel?: string
          created_at?: string
          id?: string
          is_active?: boolean
          last_sent_at?: string | null
          offset_minutes?: number
          org_id?: string
          recipients?: NonNullable<Json>
          template?: string | null
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_reminders_block_event_id_fkey"
            columns: ["block_event_id"]
            isOneToOne: false
            referencedRelation: "block_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_reminders_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "itinerary_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_reminders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_reminders_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      itinerary_templates: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_industry: boolean
          name: string
          org_id: string | null
          partner_id: string | null
          payload: NonNullable<Json>
          template_data: NonNullable<Json>
          updated_at: string
          visible_to_all: boolean
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_industry?: boolean
          name: string
          org_id?: string | null
          partner_id?: string | null
          payload?: NonNullable<Json>
          template_data?: NonNullable<Json>
          updated_at?: string
          visible_to_all?: boolean
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_industry?: boolean
          name?: string
          org_id?: string | null
          partner_id?: string | null
          payload?: NonNullable<Json>
          template_data?: NonNullable<Json>
          updated_at?: string
          visible_to_all?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "itinerary_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "itinerary_templates_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_lessons: {
        Row: {
          created_at: string
          description: string | null
          duration_seconds: number | null
          id: string
          is_published: boolean
          module_id: string
          sort_order: number
          title: string
          updated_at: string
          youtube_url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          duration_seconds?: number | null
          id?: string
          is_published?: boolean
          module_id: string
          sort_order?: number
          title: string
          updated_at?: string
          youtube_url: string
        }
        Update: {
          created_at?: string
          description?: string | null
          duration_seconds?: number | null
          id?: string
          is_published?: boolean
          module_id?: string
          sort_order?: number
          title?: string
          updated_at?: string
          youtube_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_lessons_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "learning_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_modules: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_published: boolean
          sort_order: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      learning_progress: {
        Row: {
          completed_at: string
          id: string
          lesson_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          id?: string
          lesson_id: string
          user_id: string
        }
        Update: {
          completed_at?: string
          id?: string
          lesson_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "learning_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      marriage_license_checklists: {
        Row: {
          bringer_name: string | null
          created_at: string
          id: string
          mailed_back_date: string | null
          notes: string | null
          obtained: boolean
          obtained_date: string | null
          org_id: string
          registry_office: string | null
          trip_id: string
          updated_at: string
          witness_1_name: string | null
          witness_2_name: string | null
        }
        ComputedFields: never
        Insert: {
          bringer_name?: string | null
          created_at?: string
          id?: string
          mailed_back_date?: string | null
          notes?: string | null
          obtained?: boolean
          obtained_date?: string | null
          org_id: string
          registry_office?: string | null
          trip_id: string
          updated_at?: string
          witness_1_name?: string | null
          witness_2_name?: string | null
        }
        Update: {
          bringer_name?: string | null
          created_at?: string
          id?: string
          mailed_back_date?: string | null
          notes?: string | null
          obtained?: boolean
          obtained_date?: string | null
          org_id?: string
          registry_office?: string | null
          trip_id?: string
          updated_at?: string
          witness_1_name?: string | null
          witness_2_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marriage_license_checklists_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          body: string
          builder_data: Json | null
          category_id: string | null
          channel: string
          created_at: string
          id: string
          name: string
          org_id: string | null
          partner_id: string | null
          subject: string | null
          updated_at: string
          visible_to_all: boolean
        }
        ComputedFields: never
        Insert: {
          body?: string
          builder_data?: Json | null
          category_id?: string | null
          channel?: string
          created_at?: string
          id?: string
          name: string
          org_id?: string | null
          partner_id?: string | null
          subject?: string | null
          updated_at?: string
          visible_to_all?: boolean
        }
        Update: {
          body?: string
          builder_data?: Json | null
          category_id?: string | null
          channel?: string
          created_at?: string
          id?: string
          name?: string
          org_id?: string | null
          partner_id?: string | null
          subject?: string | null
          updated_at?: string
          visible_to_all?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "message_templates_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "template_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_templates_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      migration_items: {
        Row: {
          created_at: string
          entity_type: string
          error_message: string | null
          id: string
          mapped_payload: NonNullable<Json>
          org_id: string
          raw_payload: NonNullable<Json>
          run_id: string
          status: string
          target_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_type: string
          error_message?: string | null
          id?: string
          mapped_payload?: NonNullable<Json>
          org_id: string
          raw_payload?: NonNullable<Json>
          run_id: string
          status?: string
          target_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          entity_type?: string
          error_message?: string | null
          id?: string
          mapped_payload?: NonNullable<Json>
          org_id?: string
          raw_payload?: NonNullable<Json>
          run_id?: string
          status?: string
          target_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "migration_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "migration_items_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "migration_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      migration_runs: {
        Row: {
          completed_at: string | null
          connection_token: string
          created_at: string
          id: string
          last_heartbeat_at: string
          org_id: string
          source: string
          started_at: string
          status: string
          total_imported: number
          total_scraped: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          connection_token?: string
          created_at?: string
          id?: string
          last_heartbeat_at?: string
          org_id: string
          source?: string
          started_at?: string
          status?: string
          total_imported?: number
          total_scraped?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          connection_token?: string
          created_at?: string
          id?: string
          last_heartbeat_at?: string
          org_id?: string
          source?: string
          started_at?: string
          status?: string
          total_imported?: number
          total_scraped?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "migration_runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_list_members: {
        Row: {
          added_at: string
          contact_id: string
          id: string
          list_id: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          contact_id: string
          id?: string
          list_id: string
          org_id: string
        }
        Update: {
          added_at?: string
          contact_id?: string
          id?: string
          list_id?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "newsletter_list_members_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletter_list_members_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "newsletter_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletter_list_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_lists: {
        Row: {
          contact_count: number
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          keep_synced: boolean
          name: string
          org_id: string
          source_config: NonNullable<Json>
          source_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_count?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          keep_synced?: boolean
          name: string
          org_id: string
          source_config?: NonNullable<Json>
          source_type?: string
          updated_at?: string
        }
        Update: {
          contact_count?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          keep_synced?: boolean
          name?: string
          org_id?: string
          source_config?: NonNullable<Json>
          source_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "newsletter_lists_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_runs: {
        Row: {
          batch_id: string | null
          error_message: string | null
          id: string
          newsletter_id: string
          org_id: string
          recipient_count: number
          run_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          error_message?: string | null
          id?: string
          newsletter_id: string
          org_id: string
          recipient_count?: number
          run_at?: string
          status?: string
        }
        Update: {
          batch_id?: string | null
          error_message?: string | null
          id?: string
          newsletter_id?: string
          org_id?: string
          recipient_count?: number
          run_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "newsletter_runs_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "email_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletter_runs_newsletter_id_fkey"
            columns: ["newsletter_id"]
            isOneToOne: false
            referencedRelation: "newsletters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletter_runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletters: {
        Row: {
          builder_data: Json | null
          created_at: string
          created_by: string | null
          daily_send_limit: number | null
          extra_tag_ids: string[]
          from_email: string | null
          from_name: string | null
          html_body: string | null
          id: string
          last_batch_id: string | null
          last_run_at: string | null
          list_ids: string[]
          name: string
          next_run_at: string | null
          org_id: string
          pending_contact_ids: string[]
          preview_text: string | null
          recurrence: Json | null
          reply_to: string | null
          schedule_type: string
          scheduled_at: string | null
          slow_send_enabled: boolean
          slow_send_hours: number | null
          status: string
          subject: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          builder_data?: Json | null
          created_at?: string
          created_by?: string | null
          daily_send_limit?: number | null
          extra_tag_ids?: string[]
          from_email?: string | null
          from_name?: string | null
          html_body?: string | null
          id?: string
          last_batch_id?: string | null
          last_run_at?: string | null
          list_ids?: string[]
          name?: string
          next_run_at?: string | null
          org_id: string
          pending_contact_ids?: string[]
          preview_text?: string | null
          recurrence?: Json | null
          reply_to?: string | null
          schedule_type?: string
          scheduled_at?: string | null
          slow_send_enabled?: boolean
          slow_send_hours?: number | null
          status?: string
          subject?: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          builder_data?: Json | null
          created_at?: string
          created_by?: string | null
          daily_send_limit?: number | null
          extra_tag_ids?: string[]
          from_email?: string | null
          from_name?: string | null
          html_body?: string | null
          id?: string
          last_batch_id?: string | null
          last_run_at?: string | null
          list_ids?: string[]
          name?: string
          next_run_at?: string | null
          org_id?: string
          pending_contact_ids?: string[]
          preview_text?: string | null
          recurrence?: Json | null
          reply_to?: string | null
          schedule_type?: string
          scheduled_at?: string | null
          slow_send_enabled?: boolean
          slow_send_hours?: number | null
          status?: string
          subject?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "newsletters_last_batch_id_fkey"
            columns: ["last_batch_id"]
            isOneToOne: false
            referencedRelation: "email_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletters_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      officiant_discovery_responses: {
        Row: {
          answer: string | null
          created_at: string
          id: string
          org_id: string
          partner: string
          question: string
          submitted_at: string | null
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          created_at?: string
          id?: string
          org_id: string
          partner: string
          question: string
          submitted_at?: string | null
          trip_id: string
          updated_at?: string
        }
        Update: {
          answer?: string | null
          created_at?: string
          id?: string
          org_id?: string
          partner?: string
          question?: string
          submitted_at?: string | null
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "officiant_discovery_responses_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_progress: {
        Row: {
          created_at: string
          dismissed_at: string | null
          id: string
          org_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dismissed_at?: string | null
          id?: string
          org_id: string
        }
        Update: {
          created_at?: string
          dismissed_at?: string | null
          id?: string
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_progress_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      open_shifts: {
        Row: {
          block_id: string | null
          created_at: string
          created_by: string
          description: string | null
          end_time: string | null
          hourly_rate: number | null
          id: string
          location: string | null
          org_id: string
          shift_date: string | null
          slots_available: number
          slots_filled: number
          start_time: string | null
          status: string
          title: string
          trip_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          block_id?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          end_time?: string | null
          hourly_rate?: number | null
          id?: string
          location?: string | null
          org_id: string
          shift_date?: string | null
          slots_available?: number
          slots_filled?: number
          start_time?: string | null
          status?: string
          title: string
          trip_id?: string | null
          updated_at?: string
        }
        Update: {
          block_id?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          end_time?: string | null
          hourly_rate?: number | null
          id?: string
          location?: string | null
          org_id?: string
          shift_date?: string | null
          slots_available?: number
          slots_filled?: number
          start_time?: string | null
          status?: string
          title?: string
          trip_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "open_shifts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "open_shifts_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      org_addons: {
        Row: {
          activated_at: string | null
          addon_key: string
          cancelled_at: string | null
          created_at: string
          id: string
          is_active: boolean
          org_id: string
          stripe_subscription_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          addon_key: string
          cancelled_at?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          org_id: string
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          addon_key?: string
          cancelled_at?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          org_id?: string
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_addons_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_brand_identities: {
        Row: {
          brand_color: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          email_from_name: string | null
          id: string
          logo_url: string | null
          mailing_address: string | null
          monogram_url: string | null
          name: string | null
          org_id: string
          preset_id: string
          social_website: string | null
          tagline: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_color?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          email_from_name?: string | null
          id?: string
          logo_url?: string | null
          mailing_address?: string | null
          monogram_url?: string | null
          name?: string | null
          org_id: string
          preset_id: string
          social_website?: string | null
          tagline?: string | null
          updated_at?: string
        }
        Update: {
          brand_color?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          email_from_name?: string | null
          id?: string
          logo_url?: string | null
          mailing_address?: string | null
          monogram_url?: string | null
          name?: string | null
          org_id?: string
          preset_id?: string
          social_website?: string | null
          tagline?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_brand_identities_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_brand_identities_preset_id_fkey"
            columns: ["preset_id"]
            isOneToOne: false
            referencedRelation: "persona_presets"
            referencedColumns: ["id"]
          },
        ]
      }
      org_feature_overrides: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          org_id: string
          override_key: string
          updated_at: string
          value_text: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          org_id: string
          override_key: string
          updated_at?: string
          value_text?: string | null
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          org_id?: string
          override_key?: string
          updated_at?: string
          value_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "org_feature_overrides_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_fees: {
        Row: {
          created_at: string
          id: string
          management_fee_rate: number
          org_id: string
          tax_label: string
          tax_rate: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          management_fee_rate?: number
          org_id: string
          tax_label?: string
          tax_rate?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          management_fee_rate?: number
          org_id?: string
          tax_label?: string
          tax_rate?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_fees_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_modules: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          module_key: string
          org_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          module_key: string
          org_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          module_key?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_modules_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_notes: {
        Row: {
          comm_type: string
          content: string
          created_at: string
          id: string
          org_id: string
          subject: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comm_type?: string
          content: string
          created_at?: string
          id?: string
          org_id: string
          subject?: string | null
          user_id: string
        }
        Update: {
          comm_type?: string
          content?: string
          created_at?: string
          id?: string
          org_id?: string
          subject?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_notes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_partners: {
        Row: {
          created_at: string
          id: string
          linked_at: string
          linked_via: string
          org_id: string
          partner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          linked_at?: string
          linked_via?: string
          org_id: string
          partner_id: string
        }
        Update: {
          created_at?: string
          id?: string
          linked_at?: string
          linked_via?: string
          org_id?: string
          partner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_partners_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_partners_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      org_payment_keys: {
        Row: {
          api_key: string
          created_at: string
          environment: string
          id: string
          is_valid: boolean
          location_id: string | null
          org_id: string
          provider: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          api_key: string
          created_at?: string
          environment?: string
          id?: string
          is_valid?: boolean
          location_id?: string | null
          org_id: string
          provider: string
          updated_at?: string
        }
        Update: {
          api_key?: string
          created_at?: string
          environment?: string
          id?: string
          is_valid?: boolean
          location_id?: string | null
          org_id?: string
          provider?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_payment_keys_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_persona: {
        Row: {
          created_at: string
          custom_event_tabs: string[]
          custom_hidden_cards: string[]
          custom_modules: string[]
          custom_sidebar: string[]
          extra_preset_ids: string[]
          id: string
          is_custom: boolean
          org_id: string
          preset_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_event_tabs?: string[]
          custom_hidden_cards?: string[]
          custom_modules?: string[]
          custom_sidebar?: string[]
          extra_preset_ids?: string[]
          id?: string
          is_custom?: boolean
          org_id: string
          preset_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          custom_event_tabs?: string[]
          custom_hidden_cards?: string[]
          custom_modules?: string[]
          custom_sidebar?: string[]
          extra_preset_ids?: string[]
          id?: string
          is_custom?: boolean
          org_id?: string
          preset_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_persona_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_persona_preset_id_fkey"
            columns: ["preset_id"]
            isOneToOne: false
            referencedRelation: "persona_presets"
            referencedColumns: ["id"]
          },
        ]
      }
      org_stripe_keys: {
        Row: {
          created_at: string
          id: string
          is_valid: boolean
          org_id: string
          stripe_secret_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_valid?: boolean
          org_id: string
          stripe_secret_key: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_valid?: boolean
          org_id?: string
          stripe_secret_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_stripe_keys_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_taxes: {
        Row: {
          created_at: string
          id: string
          label: string
          org_id: string
          rate: number
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label?: string
          org_id: string
          rate?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          org_id?: string
          rate?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_taxes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_twilio_connections: {
        Row: {
          account_name: string | null
          account_sid: string
          api_key_secret: string | null
          api_key_sid: string | null
          auth_token: string
          created_at: string | null
          forward_enabled: boolean
          forward_phone: string | null
          forward_phones: NonNullable<Json>
          id: string
          is_active: boolean | null
          org_id: string
          phone_number: string | null
          twiml_app_sid: string | null
          updated_at: string | null
          voicemail_greeting: string | null
        }
        ComputedFields: never
        Insert: {
          account_name?: string | null
          account_sid: string
          api_key_secret?: string | null
          api_key_sid?: string | null
          auth_token: string
          created_at?: string | null
          forward_enabled?: boolean
          forward_phone?: string | null
          forward_phones?: NonNullable<Json>
          id?: string
          is_active?: boolean | null
          org_id: string
          phone_number?: string | null
          twiml_app_sid?: string | null
          updated_at?: string | null
          voicemail_greeting?: string | null
        }
        Update: {
          account_name?: string | null
          account_sid?: string
          api_key_secret?: string | null
          api_key_sid?: string | null
          auth_token?: string
          created_at?: string | null
          forward_enabled?: boolean
          forward_phone?: string | null
          forward_phones?: NonNullable<Json>
          id?: string
          is_active?: boolean | null
          org_id?: string
          phone_number?: string | null
          twiml_app_sid?: string | null
          updated_at?: string | null
          voicemail_greeting?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "org_twilio_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_xero_accounts: {
        Row: {
          account_type: string | null
          code: string | null
          created_at: string
          id: string
          kind: string
          name: string
          org_id: string
          rate: number | null
          tax_type: string | null
          xero_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_type?: string | null
          code?: string | null
          created_at?: string
          id?: string
          kind: string
          name: string
          org_id: string
          rate?: number | null
          tax_type?: string | null
          xero_id?: string | null
        }
        Update: {
          account_type?: string | null
          code?: string | null
          created_at?: string
          id?: string
          kind?: string
          name?: string
          org_id?: string
          rate?: number | null
          tax_type?: string | null
          xero_id?: string | null
        }
        Relationships: []
      }
      org_xero_connections: {
        Row: {
          access_token: string | null
          available_tenants: NonNullable<Json>
          base_currency: string | null
          connected_by: string | null
          connected_email: string | null
          created_at: string
          id: string
          last_error: string | null
          last_pull_cursor: string | null
          last_sync_at: string | null
          org_id: string
          push_expenses: boolean
          refresh_token: string | null
          status: string
          sync_mode: string
          tenant_id: string | null
          tenant_name: string | null
          token_expires_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          available_tenants?: NonNullable<Json>
          base_currency?: string | null
          connected_by?: string | null
          connected_email?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          last_pull_cursor?: string | null
          last_sync_at?: string | null
          org_id: string
          push_expenses?: boolean
          refresh_token?: string | null
          status?: string
          sync_mode?: string
          tenant_id?: string | null
          tenant_name?: string | null
          token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          access_token?: string | null
          available_tenants?: NonNullable<Json>
          base_currency?: string | null
          connected_by?: string | null
          connected_email?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          last_pull_cursor?: string | null
          last_sync_at?: string | null
          org_id?: string
          push_expenses?: boolean
          refresh_token?: string | null
          status?: string
          sync_mode?: string
          tenant_id?: string | null
          tenant_name?: string | null
          token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      org_xero_mappings: {
        Row: {
          created_at: string
          id: string
          local_id: string
          local_label: string | null
          mapping_type: string
          org_id: string
          updated_at: string
          xero_label: string | null
          xero_value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          local_id: string
          local_label?: string | null
          mapping_type: string
          org_id: string
          updated_at?: string
          xero_label?: string | null
          xero_value: string
        }
        Update: {
          created_at?: string
          id?: string
          local_id?: string
          local_label?: string | null
          mapping_type?: string
          org_id?: string
          updated_at?: string
          xero_label?: string | null
          xero_value?: string
        }
        Relationships: []
      }
      organizations: {
        Row: {
          automated_emails_paused: boolean
          brand_color: string | null
          canceled_at: string | null
          cancellation_reason: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          currency: string | null
          custom_domain: string | null
          email_signature: string | null
          footer_image_url: string | null
          header_image_url: string | null
          id: string
          is_active: boolean
          logo_url: string | null
          mailing_address: string | null
          monogram_url: string | null
          mrr_cents: number
          name: string
          org_inbound_id: string | null
          owner_id: string
          payment_provider: string
          plan: string
          previous_plan: string | null
          promo_captured_at: string | null
          promo_claim_deadline: string | null
          promo_code: string | null
          promo_coupon_id: string | null
          promo_percent_off: number | null
          slug: string
          social_facebook: string | null
          social_instagram: string | null
          social_linkedin: string | null
          social_tiktok: string | null
          social_website: string | null
          staff_share_token: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          tagline: string | null
          tax_country: string
          timezone: string | null
          trial_ends_at: string | null
          updated_at: string
          white_glove_enabled: boolean
          wizard_completed_at: string | null
        }
        ComputedFields: never
        Insert: {
          automated_emails_paused?: boolean
          brand_color?: string | null
          canceled_at?: string | null
          cancellation_reason?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string | null
          custom_domain?: string | null
          email_signature?: string | null
          footer_image_url?: string | null
          header_image_url?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          mailing_address?: string | null
          monogram_url?: string | null
          mrr_cents?: number
          name: string
          org_inbound_id?: string | null
          owner_id: string
          payment_provider?: string
          plan?: string
          previous_plan?: string | null
          promo_captured_at?: string | null
          promo_claim_deadline?: string | null
          promo_code?: string | null
          promo_coupon_id?: string | null
          promo_percent_off?: number | null
          slug?: string
          social_facebook?: string | null
          social_instagram?: string | null
          social_linkedin?: string | null
          social_tiktok?: string | null
          social_website?: string | null
          staff_share_token?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tagline?: string | null
          tax_country?: string
          timezone?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          white_glove_enabled?: boolean
          wizard_completed_at?: string | null
        }
        Update: {
          automated_emails_paused?: boolean
          brand_color?: string | null
          canceled_at?: string | null
          cancellation_reason?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string | null
          custom_domain?: string | null
          email_signature?: string | null
          footer_image_url?: string | null
          header_image_url?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          mailing_address?: string | null
          monogram_url?: string | null
          mrr_cents?: number
          name?: string
          org_inbound_id?: string | null
          owner_id?: string
          payment_provider?: string
          plan?: string
          previous_plan?: string | null
          promo_captured_at?: string | null
          promo_claim_deadline?: string | null
          promo_code?: string | null
          promo_coupon_id?: string | null
          promo_percent_off?: number | null
          slug?: string
          social_facebook?: string | null
          social_instagram?: string | null
          social_linkedin?: string | null
          social_tiktok?: string | null
          social_website?: string | null
          staff_share_token?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tagline?: string | null
          tax_country?: string
          timezone?: string | null
          trial_ends_at?: string | null
          updated_at?: string
          white_glove_enabled?: boolean
          wizard_completed_at?: string | null
        }
        Relationships: []
      }
      overage_tracking: {
        Row: {
          billed_at: string | null
          billing_month: string
          created_at: string
          high_water_mark: number
          id: string
          org_id: string
          plan_limit: number
          rate_cents: number
          resource_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billed_at?: string | null
          billing_month: string
          created_at?: string
          high_water_mark?: number
          id?: string
          org_id: string
          plan_limit?: number
          rate_cents?: number
          resource_type: string
          updated_at?: string
        }
        Update: {
          billed_at?: string | null
          billing_month?: string
          created_at?: string
          high_water_mark?: number
          id?: string
          org_id?: string
          plan_limit?: number
          rate_cents?: number
          resource_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "overage_tracking_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      page_views: {
        Row: {
          city: string | null
          country: string | null
          created_at: string
          id: string
          ip_address: string | null
          path: string
          referrer: string | null
          region: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          country?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          path: string
          referrer?: string | null
          region?: string | null
          user_agent?: string | null
        }
        Update: {
          city?: string | null
          country?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          path?: string
          referrer?: string | null
          region?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      partner_members: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          notes: string | null
          partner_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id?: string
          notes?: string | null
          partner_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          notes?: string | null
          partner_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_members_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_students: {
        Row: {
          actual_graduation_date: string | null
          cohort: string | null
          created_at: string
          email: string
          expected_graduation_date: string | null
          full_name: string | null
          id: string
          notes: string | null
          partner_id: string
          school: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_graduation_date?: string | null
          cohort?: string | null
          created_at?: string
          email: string
          expected_graduation_date?: string | null
          full_name?: string | null
          id?: string
          notes?: string | null
          partner_id: string
          school?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          actual_graduation_date?: string | null
          cohort?: string | null
          created_at?: string
          email?: string
          expected_graduation_date?: string | null
          full_name?: string | null
          id?: string
          notes?: string | null
          partner_id?: string
          school?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_students_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_users: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          partner_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id?: string
          partner_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          partner_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_users_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partners: {
        Row: {
          badge_color: string
          badge_label: string
          code: string
          created_at: string
          discount_count: number
          discount_eligibility: string
          discount_percent: number
          discount_unit: string
          featured_on_homepage: boolean
          homepage_sort_order: number
          id: string
          info_description: string | null
          info_logo_url: string | null
          info_title: string | null
          is_active: boolean
          logo_url: string | null
          members_portal_enabled: boolean
          name: string
          referrer_id: string | null
          slug: string
          stripe_coupon_id: string | null
          student_after_count: number
          student_after_percent: number
          student_after_unit: string
          student_free_months: number
          student_program_enabled: boolean
          students_portal_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          badge_color?: string
          badge_label?: string
          code: string
          created_at?: string
          discount_count?: number
          discount_eligibility?: string
          discount_percent?: number
          discount_unit?: string
          featured_on_homepage?: boolean
          homepage_sort_order?: number
          id?: string
          info_description?: string | null
          info_logo_url?: string | null
          info_title?: string | null
          is_active?: boolean
          logo_url?: string | null
          members_portal_enabled?: boolean
          name: string
          referrer_id?: string | null
          slug: string
          stripe_coupon_id?: string | null
          student_after_count?: number
          student_after_percent?: number
          student_after_unit?: string
          student_free_months?: number
          student_program_enabled?: boolean
          students_portal_enabled?: boolean
          updated_at?: string
        }
        Update: {
          badge_color?: string
          badge_label?: string
          code?: string
          created_at?: string
          discount_count?: number
          discount_eligibility?: string
          discount_percent?: number
          discount_unit?: string
          featured_on_homepage?: boolean
          homepage_sort_order?: number
          id?: string
          info_description?: string | null
          info_logo_url?: string | null
          info_title?: string | null
          is_active?: boolean
          logo_url?: string | null
          members_portal_enabled?: boolean
          name?: string
          referrer_id?: string | null
          slug?: string
          stripe_coupon_id?: string | null
          student_after_count?: number
          student_after_percent?: number
          student_after_unit?: string
          student_free_months?: number
          student_program_enabled?: boolean
          students_portal_enabled?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partners_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "referrers"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_terms: {
        Row: {
          balance_due_days: number
          created_at: string
          deposit_percent: number
          description: string | null
          id: string
          is_default: boolean
          label: string
          org_id: string
          schedule_type: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balance_due_days?: number
          created_at?: string
          deposit_percent?: number
          description?: string | null
          id?: string
          is_default?: boolean
          label: string
          org_id: string
          schedule_type?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          balance_due_days?: number
          created_at?: string
          deposit_percent?: number
          description?: string | null
          id?: string
          is_default?: boolean
          label?: string
          org_id?: string
          schedule_type?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_terms_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          client_id: string
          created_at: string
          currency: string
          due_date: string | null
          id: string
          package_type: string | null
          status: Database["public"]["Enums"]["payment_status"]
          stripe_session_id: string | null
          trip_id: string | null
          xero_invoice_id: string | null
          xero_invoice_number: string | null
          xero_payment_id: string | null
          xero_synced_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_id: string
          created_at?: string
          currency?: string
          due_date?: string | null
          id?: string
          package_type?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          stripe_session_id?: string | null
          trip_id?: string | null
          xero_invoice_id?: string | null
          xero_invoice_number?: string | null
          xero_payment_id?: string | null
          xero_synced_at?: string | null
        }
        Update: {
          amount?: number
          client_id?: string
          created_at?: string
          currency?: string
          due_date?: string | null
          id?: string
          package_type?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          stripe_session_id?: string | null
          trip_id?: string | null
          xero_invoice_id?: string | null
          xero_invoice_number?: string | null
          xero_payment_id?: string | null
          xero_synced_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      pdf_target_publications: {
        Row: {
          design_id: string
          design_kind: string
          id: string
          org_id: string
          published_at: string
          published_by: string | null
          target: Database["public"]["Enums"]["pdf_target"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          design_id: string
          design_kind: string
          id?: string
          org_id: string
          published_at?: string
          published_by?: string | null
          target: Database["public"]["Enums"]["pdf_target"]
          updated_at?: string
        }
        Update: {
          design_id?: string
          design_kind?: string
          id?: string
          org_id?: string
          published_at?: string
          published_by?: string | null
          target?: Database["public"]["Enums"]["pdf_target"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdf_target_publications_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_alert_digests: {
        Row: {
          action_key: string
          body: string
          created_at: string
          id: string
          meta: Json | null
          mode: string
          org_id: string
          title: string
          url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_key: string
          body: string
          created_at?: string
          id?: string
          meta?: Json | null
          mode?: string
          org_id: string
          title: string
          url?: string | null
          user_id: string
        }
        Update: {
          action_key?: string
          body?: string
          created_at?: string
          id?: string
          meta?: Json | null
          mode?: string
          org_id?: string
          title?: string
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pending_alert_digests_action_key_fkey"
            columns: ["action_key"]
            isOneToOne: false
            referencedRelation: "alert_actions"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "pending_alert_digests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_form_samples: {
        Row: {
          created_at: string
          detected_at: string | null
          form_source_id: string | null
          id: string
          org_id: string
          raw_data: NonNullable<Json>
          sender: string | null
          source_type: string
          status: string
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detected_at?: string | null
          form_source_id?: string | null
          id?: string
          org_id: string
          raw_data?: NonNullable<Json>
          sender?: string | null
          source_type?: string
          status?: string
          subject?: string | null
        }
        Update: {
          created_at?: string
          detected_at?: string | null
          form_source_id?: string | null
          id?: string
          org_id?: string
          raw_data?: NonNullable<Json>
          sender?: string | null
          source_type?: string
          status?: string
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pending_form_samples_form_source_id_fkey"
            columns: ["form_source_id"]
            isOneToOne: false
            referencedRelation: "form_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pending_form_samples_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      persona_presets: {
        Row: {
          color: string
          created_at: string
          description: string | null
          enabled_event_tabs: string[]
          enabled_modules: string[]
          hidden_event_cards: string[]
          icon: string
          id: string
          is_hidden: boolean
          is_system: boolean
          name: string
          org_id: string | null
          sidebar_config: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          description?: string | null
          enabled_event_tabs?: string[]
          enabled_modules?: string[]
          hidden_event_cards?: string[]
          icon?: string
          id?: string
          is_hidden?: boolean
          is_system?: boolean
          name: string
          org_id?: string | null
          sidebar_config?: string[]
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          description?: string | null
          enabled_event_tabs?: string[]
          enabled_modules?: string[]
          hidden_event_cards?: string[]
          icon?: string
          id?: string
          is_hidden?: boolean
          is_system?: boolean
          name?: string
          org_id?: string | null
          sidebar_config?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "persona_presets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          client_type_key: string
          color: string
          created_at: string
          id: string
          name: string
          org_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_type_key: string
          color?: string
          created_at?: string
          id?: string
          name: string
          org_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          client_type_key?: string
          color?: string
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_stages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active_org_id: string | null
          address: string | null
          always_include_signature: boolean
          avatar_url: string | null
          chat_idle_minutes: number | null
          company_name: string | null
          company_slogan: string | null
          created_at: string
          email: string | null
          email_signature: string | null
          first_name: string | null
          full_name: string | null
          id: string
          job_title: string | null
          last_name: string | null
          learn_dismissed_at: string | null
          location: string | null
          mobile_phone: string | null
          phone: string | null
          phone_extension: string | null
          source: string | null
          status: string
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          active_org_id?: string | null
          address?: string | null
          always_include_signature?: boolean
          avatar_url?: string | null
          chat_idle_minutes?: number | null
          company_name?: string | null
          company_slogan?: string | null
          created_at?: string
          email?: string | null
          email_signature?: string | null
          first_name?: string | null
          full_name?: string | null
          id: string
          job_title?: string | null
          last_name?: string | null
          learn_dismissed_at?: string | null
          location?: string | null
          mobile_phone?: string | null
          phone?: string | null
          phone_extension?: string | null
          source?: string | null
          status?: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          active_org_id?: string | null
          address?: string | null
          always_include_signature?: boolean
          avatar_url?: string | null
          chat_idle_minutes?: number | null
          company_name?: string | null
          company_slogan?: string | null
          created_at?: string
          email?: string | null
          email_signature?: string | null
          first_name?: string | null
          full_name?: string | null
          id?: string
          job_title?: string | null
          last_name?: string | null
          learn_dismissed_at?: string | null
          location?: string | null
          mobile_phone?: string | null
          phone?: string | null
          phone_extension?: string | null
          source?: string | null
          status?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      proof_comments: {
        Row: {
          content: string
          created_at: string
          id: string
          org_id: string
          proof_image_id: string
          sender_role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          org_id: string
          proof_image_id: string
          sender_role?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          org_id?: string
          proof_image_id?: string
          sender_role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proof_comments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proof_comments_proof_image_id_fkey"
            columns: ["proof_image_id"]
            isOneToOne: false
            referencedRelation: "proof_images"
            referencedColumns: ["id"]
          },
        ]
      }
      proof_images: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          file_name: string
          file_url: string
          id: string
          org_id: string
          proof_set_id: string
          sort_order: number
          status: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          file_name: string
          file_url: string
          id?: string
          org_id: string
          proof_set_id: string
          sort_order?: number
          status?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          file_name?: string
          file_url?: string
          id?: string
          org_id?: string
          proof_set_id?: string
          sort_order?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "proof_images_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proof_images_proof_set_id_fkey"
            columns: ["proof_set_id"]
            isOneToOne: false
            referencedRelation: "proof_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      proof_sets: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          id: string
          org_id: string
          status: string
          title: string
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          org_id: string
          status?: string
          title: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          org_id?: string
          status?: string
          title?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "proof_sets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proof_sets_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_activity: {
        Row: {
          actor: string | null
          created_at: string
          event: string
          id: string
          meta: NonNullable<Json>
          proposal_id: string
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          created_at?: string
          event: string
          id?: string
          meta?: NonNullable<Json>
          proposal_id: string
        }
        Update: {
          actor?: string | null
          created_at?: string
          event?: string
          id?: string
          meta?: NonNullable<Json>
          proposal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposal_activity_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_line_items: {
        Row: {
          client_accepted: boolean
          created_at: string
          description: string
          id: string
          is_optional: boolean
          proposal_id: string
          quantity: number
          sort_order: number
          source_addon_key: string | null
          subtotal: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          client_accepted?: boolean
          created_at?: string
          description?: string
          id?: string
          is_optional?: boolean
          proposal_id: string
          quantity?: number
          sort_order?: number
          source_addon_key?: string | null
          subtotal?: number
          unit_price?: number
        }
        Update: {
          client_accepted?: boolean
          created_at?: string
          description?: string
          id?: string
          is_optional?: boolean
          proposal_id?: string
          quantity?: number
          sort_order?: number
          source_addon_key?: string | null
          subtotal?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "proposal_line_items_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      proposals: {
        Row: {
          approved_at: string | null
          approved_by_ip: string | null
          approved_by_name: string | null
          contact_id: string | null
          converted_event_id: string | null
          cover_note: string | null
          created_at: string
          created_by: string | null
          currency: string
          decline_reason: string | null
          declined_at: string | null
          event_type_id: string | null
          expires_at: string | null
          id: string
          org_id: string
          package_id: string | null
          public_token: string
          sent_at: string | null
          status: string
          subtotal: number
          tax_rate: number
          terms: string | null
          title: string
          total: number
          updated_at: string
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by_ip?: string | null
          approved_by_name?: string | null
          contact_id?: string | null
          converted_event_id?: string | null
          cover_note?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          decline_reason?: string | null
          declined_at?: string | null
          event_type_id?: string | null
          expires_at?: string | null
          id?: string
          org_id: string
          package_id?: string | null
          public_token?: string
          sent_at?: string | null
          status?: string
          subtotal?: number
          tax_rate?: number
          terms?: string | null
          title?: string
          total?: number
          updated_at?: string
          viewed_at?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by_ip?: string | null
          approved_by_name?: string | null
          contact_id?: string | null
          converted_event_id?: string | null
          cover_note?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          decline_reason?: string | null
          declined_at?: string | null
          event_type_id?: string | null
          expires_at?: string | null
          id?: string
          org_id?: string
          package_id?: string | null
          public_token?: string
          sent_at?: string | null
          status?: string
          subtotal?: number
          tax_rate?: number
          terms?: string | null
          title?: string
          total?: number
          updated_at?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "proposals_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_converted_event_id_fkey"
            columns: ["converted_event_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      public_shift_claims: {
        Row: {
          confirmation_token: string
          confirmed_at: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          org_id: string
          phone: string | null
          shift_id: string
          staff_member_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confirmation_token?: string
          confirmed_at?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          org_id: string
          phone?: string | null
          shift_id: string
          staff_member_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          confirmation_token?: string
          confirmed_at?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          org_id?: string
          phone?: string | null
          shift_id?: string
          staff_member_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_shift_claims_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_shift_claims_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "open_shifts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "public_shift_claims_staff_member_id_fkey"
            columns: ["staff_member_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string | null
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string | null
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string | null
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      push_vapid_keys: {
        Row: {
          created_at: string | null
          id: number
          private_key_jwk: NonNullable<Json>
          public_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: number
          private_key_jwk: NonNullable<Json>
          public_key: string
        }
        Update: {
          created_at?: string | null
          id?: number
          private_key_jwk?: NonNullable<Json>
          public_key?: string
        }
        Relationships: []
      }
      quo_balances: {
        Row: {
          created_at: string
          id: string
          monthly_quos: number
          monthly_reset_at: string
          org_id: string
          top_up_quos: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          monthly_quos?: number
          monthly_reset_at?: string
          org_id: string
          top_up_quos?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          monthly_quos?: number
          monthly_reset_at?: string
          org_id?: string
          top_up_quos?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quo_balances_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      quo_transactions: {
        Row: {
          action: string
          amount: number
          created_at: string
          id: string
          monthly_after: number
          org_id: string
          source: string
          top_up_after: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          amount: number
          created_at?: string
          id?: string
          monthly_after?: number
          org_id: string
          source?: string
          top_up_after?: number
          user_id: string
        }
        Update: {
          action?: string
          amount?: number
          created_at?: string
          id?: string
          monthly_after?: number
          org_id?: string
          source?: string
          top_up_after?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quo_transactions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_link_clicks: {
        Row: {
          country: string | null
          created_at: string
          id: string
          ip_address: string | null
          referral_code: string
          referrer_id: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          country?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          referral_code: string
          referrer_id: string
          user_agent?: string | null
        }
        Update: {
          country?: string | null
          created_at?: string
          id?: string
          ip_address?: string | null
          referral_code?: string
          referrer_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referral_link_clicks_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "referrers"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_settings: {
        Row: {
          agreement_text: string
          cookie_duration_days: number
          default_commission_term: string
          default_commission_type: string
          default_commission_value: number
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agreement_text?: string
          cookie_duration_days?: number
          default_commission_term?: string
          default_commission_type?: string
          default_commission_value?: number
          id?: string
          updated_at?: string
        }
        Update: {
          agreement_text?: string
          cookie_duration_days?: number
          default_commission_term?: string
          default_commission_type?: string
          default_commission_value?: number
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          attribution_type: string
          commission_earned: number
          created_at: string
          id: string
          referred_email: string | null
          referred_org_id: string | null
          referred_user_id: string | null
          referrer_id: string
          status: string
          subscription_amount: number
          subscription_plan: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attribution_type?: string
          commission_earned?: number
          created_at?: string
          id?: string
          referred_email?: string | null
          referred_org_id?: string | null
          referred_user_id?: string | null
          referrer_id: string
          status?: string
          subscription_amount?: number
          subscription_plan?: string | null
          updated_at?: string
        }
        Update: {
          attribution_type?: string
          commission_earned?: number
          created_at?: string
          id?: string
          referred_email?: string | null
          referred_org_id?: string | null
          referred_user_id?: string | null
          referrer_id?: string
          status?: string
          subscription_amount?: number
          subscription_plan?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "referrers"
            referencedColumns: ["id"]
          },
        ]
      }
      referrer_payouts: {
        Row: {
          amount: number
          created_at: string
          id: string
          notes: string | null
          paid_at: string | null
          period_end: string
          period_start: string
          referrer_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          period_end: string
          period_start: string
          referrer_id: string
          status?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          period_end?: string
          period_start?: string
          referrer_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrer_payouts_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "referrers"
            referencedColumns: ["id"]
          },
        ]
      }
      referrers: {
        Row: {
          agreement_accepted_at: string | null
          assigned_country: string | null
          commission_term: string
          commission_type: string
          commission_value: number
          created_at: string
          email: string | null
          id: string
          is_super_referrer: boolean
          name: string | null
          referral_code: string
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          agreement_accepted_at?: string | null
          assigned_country?: string | null
          commission_term?: string
          commission_type?: string
          commission_value?: number
          created_at?: string
          email?: string | null
          id?: string
          is_super_referrer?: boolean
          name?: string | null
          referral_code: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          agreement_accepted_at?: string | null
          assigned_country?: string | null
          commission_term?: string
          commission_type?: string
          commission_value?: number
          created_at?: string
          email?: string | null
          id?: string
          is_super_referrer?: boolean
          name?: string | null
          referral_code?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      rehearsal_notes: {
        Row: {
          created_at: string
          general_notes: string | null
          handoffs: NonNullable<Json>
          id: string
          org_id: string
          processional_order: NonNullable<Json>
          seating_notes: string | null
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          general_notes?: string | null
          handoffs?: NonNullable<Json>
          id?: string
          org_id: string
          processional_order?: NonNullable<Json>
          seating_notes?: string | null
          trip_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          general_notes?: string | null
          handoffs?: NonNullable<Json>
          id?: string
          org_id?: string
          processional_order?: NonNullable<Json>
          seating_notes?: string | null
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rehearsal_notes_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_agreements: {
        Row: {
          body: string
          created_at: string
          id: string
          order_id: string
          org_id: string
          signature_data: string | null
          signature_method: string | null
          signed_at: string | null
          signed_by_name: string | null
          signer_ip: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          order_id: string
          org_id: string
          signature_data?: string | null
          signature_method?: string | null
          signed_at?: string | null
          signed_by_name?: string | null
          signer_ip?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          order_id?: string
          org_id?: string
          signature_data?: string | null
          signature_method?: string | null
          signed_at?: string | null
          signed_by_name?: string | null
          signer_ip?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_agreements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "rental_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_agreements_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_booking_links: {
        Row: {
          agreement_template_id: string | null
          client_payment_method: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          etransfer_date: string | null
          id: string
          order_id: string
          org_id: string
          paid_at: string | null
          payment_method: string
          signature_data: string | null
          signed_at: string | null
          signed_by_name: string | null
          status: string
          token: string
          updated_at: string
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          agreement_template_id?: string | null
          client_payment_method?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          etransfer_date?: string | null
          id?: string
          order_id: string
          org_id: string
          paid_at?: string | null
          payment_method?: string
          signature_data?: string | null
          signed_at?: string | null
          signed_by_name?: string | null
          status?: string
          token?: string
          updated_at?: string
          viewed_at?: string | null
        }
        Update: {
          agreement_template_id?: string | null
          client_payment_method?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          etransfer_date?: string | null
          id?: string
          order_id?: string
          org_id?: string
          paid_at?: string | null
          payment_method?: string
          signature_data?: string | null
          signed_at?: string | null
          signed_by_name?: string | null
          status?: string
          token?: string
          updated_at?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_booking_links_agreement_template_id_fkey"
            columns: ["agreement_template_id"]
            isOneToOne: false
            referencedRelation: "agreement_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_booking_links_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "rental_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_booking_links_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_inventory: {
        Row: {
          category: string
          condition: string
          created_at: string
          daily_rate: number
          description: string | null
          hourly_rate: number | null
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          notes: string | null
          org_id: string
          quantity_owned: number
          sku: string | null
          storage_location: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          condition?: string
          created_at?: string
          daily_rate?: number
          description?: string | null
          hourly_rate?: number | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          notes?: string | null
          org_id: string
          quantity_owned?: number
          sku?: string | null
          storage_location?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          condition?: string
          created_at?: string
          daily_rate?: number
          description?: string | null
          hourly_rate?: number | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          notes?: string | null
          org_id?: string
          quantity_owned?: number
          sku?: string | null
          storage_location?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_inventory_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_maintenance_log: {
        Row: {
          cost: number | null
          created_at: string
          description: string | null
          id: string
          inventory_item_id: string
          log_type: string
          org_id: string
          performed_at: string
          performed_by: string | null
        }
        ComputedFields: never
        Insert: {
          cost?: number | null
          created_at?: string
          description?: string | null
          id?: string
          inventory_item_id: string
          log_type?: string
          org_id: string
          performed_at?: string
          performed_by?: string | null
        }
        Update: {
          cost?: number | null
          created_at?: string
          description?: string | null
          id?: string
          inventory_item_id?: string
          log_type?: string
          org_id?: string
          performed_at?: string
          performed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_maintenance_log_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "rental_inventory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_maintenance_log_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_order_items: {
        Row: {
          created_at: string
          id: string
          inventory_item_id: string
          notes: string | null
          order_id: string
          quantity: number
          rate: number
          rate_type: string
          subtotal: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          inventory_item_id: string
          notes?: string | null
          order_id: string
          quantity?: number
          rate?: number
          rate_type?: string
          subtotal?: number
        }
        Update: {
          created_at?: string
          id?: string
          inventory_item_id?: string
          notes?: string | null
          order_id?: string
          quantity?: number
          rate?: number
          rate_type?: string
          subtotal?: number
        }
        Relationships: [
          {
            foreignKeyName: "rental_order_items_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "rental_inventory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "rental_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_orders: {
        Row: {
          client_id: string | null
          created_at: string
          created_by: string
          delivery_address: string | null
          delivery_date: string | null
          delivery_notes: string | null
          id: string
          notes: string | null
          order_number: string
          org_id: string
          pickup_date: string | null
          status: string
          subtotal: number
          tax_rate: number
          total: number
          trip_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          created_by: string
          delivery_address?: string | null
          delivery_date?: string | null
          delivery_notes?: string | null
          id?: string
          notes?: string | null
          order_number: string
          org_id: string
          pickup_date?: string | null
          status?: string
          subtotal?: number
          tax_rate?: number
          total?: number
          trip_id?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string | null
          created_at?: string
          created_by?: string
          delivery_address?: string | null
          delivery_date?: string | null
          delivery_notes?: string | null
          id?: string
          notes?: string | null
          order_number?: string
          org_id?: string
          pickup_date?: string | null
          status?: string
          subtotal?: number
          tax_rate?: number
          total?: number
          trip_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_orders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_orders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_orders_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          method: string
          notes: string | null
          order_id: string
          org_id: string
          paid_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          method?: string
          notes?: string | null
          order_id: string
          org_id: string
          paid_at?: string | null
          status?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method?: string
          notes?: string | null
          order_id?: string
          org_id?: string
          paid_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "rental_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_payments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      rental_staff_assignments: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          order_id: string
          org_id: string
          role: string
          scheduled_end: string | null
          scheduled_start: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          order_id: string
          org_id: string
          role?: string
          scheduled_end?: string | null
          scheduled_start?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          order_id?: string
          org_id?: string
          role?: string
          scheduled_end?: string | null
          scheduled_start?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_staff_assignments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "rental_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_staff_assignments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sa_client_tags: {
        Row: {
          client_id: string
          created_at: string
          id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          tag_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sa_client_tags_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sa_client_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "sa_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      sa_lead_tags: {
        Row: {
          created_at: string
          id: string
          profile_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          profile_id: string
          tag_id: string
        }
        Update: {
          created_at?: string
          id?: string
          profile_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sa_lead_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "sa_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      sa_planner_tags: {
        Row: {
          created_at: string
          id: string
          org_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          tag_id: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sa_planner_tags_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sa_planner_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "sa_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      sa_tags: {
        Row: {
          color: string | null
          created_at: string
          created_by: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          created_by: string
          id?: string
          name: string
        }
        Update: {
          color?: string | null
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      saved_filters: {
        Row: {
          created_at: string
          created_by: string
          filters: NonNullable<Json>
          id: string
          is_default: boolean
          name: string
          org_id: string
          section: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          filters?: NonNullable<Json>
          id?: string
          is_default?: boolean
          name: string
          org_id: string
          section: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          filters?: NonNullable<Json>
          id?: string
          is_default?: boolean
          name?: string
          org_id?: string
          section?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_filters_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      script_approvals: {
        Row: {
          approval_token: string
          approved_at: string | null
          approved_by_name: string | null
          client_id: string | null
          created_at: string
          decline_reason: string | null
          declined_at: string | null
          id: string
          org_id: string
          script_snapshot_html: string | null
          sent_at: string | null
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approval_token?: string
          approved_at?: string | null
          approved_by_name?: string | null
          client_id?: string | null
          created_at?: string
          decline_reason?: string | null
          declined_at?: string | null
          id?: string
          org_id: string
          script_snapshot_html?: string | null
          sent_at?: string | null
          trip_id: string
          updated_at?: string
        }
        Update: {
          approval_token?: string
          approved_at?: string | null
          approved_by_name?: string | null
          client_id?: string | null
          created_at?: string
          decline_reason?: string | null
          declined_at?: string | null
          id?: string
          org_id?: string
          script_snapshot_html?: string | null
          sent_at?: string | null
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "script_approvals_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "script_approvals_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      seating_plans: {
        Row: {
          canvas_data: NonNullable<Json>
          created_at: string
          height: number
          id: string
          name: string
          org_id: string
          trip_id: string
          updated_at: string
          width: number
        }
        ComputedFields: never
        Insert: {
          canvas_data?: NonNullable<Json>
          created_at?: string
          height?: number
          id?: string
          name?: string
          org_id: string
          trip_id: string
          updated_at?: string
          width?: number
        }
        Update: {
          canvas_data?: NonNullable<Json>
          created_at?: string
          height?: number
          id?: string
          name?: string
          org_id?: string
          trip_id?: string
          updated_at?: string
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "seating_plans_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seating_plans_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_claims: {
        Row: {
          approved_at: string | null
          claimed_at: string
          id: string
          shift_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          claimed_at?: string
          id?: string
          shift_id: string
          status?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          claimed_at?: string
          id?: string
          shift_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_claims_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "open_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      shot_list_items: {
        Row: {
          category: string
          created_at: string
          id: string
          is_completed: boolean
          notes: string | null
          priority: string
          sort_order: number
          title: string
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          id?: string
          is_completed?: boolean
          notes?: string | null
          priority?: string
          sort_order?: number
          title: string
          trip_id: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          is_completed?: boolean
          notes?: string | null
          priority?: string
          sort_order?: number
          title?: string
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shot_list_items_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_automations: {
        Row: {
          created_at: string | null
          from_number: string | null
          id: string
          is_active: boolean | null
          name: string
          org_id: string
          template_body: string
          trigger_config: Json | null
          trigger_type: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          from_number?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          org_id: string
          template_body: string
          trigger_config?: Json | null
          trigger_type: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          from_number?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          org_id?: string
          template_body?: string
          trigger_config?: Json | null
          trigger_type?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sms_automations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_log: {
        Row: {
          automation_id: string | null
          body: string
          client_id: string | null
          created_at: string | null
          direction: string | null
          from_number: string | null
          id: string
          is_read: boolean
          media_urls: string[] | null
          org_id: string
          status: string | null
          to_number: string
          trip_id: string | null
          twilio_sid: string | null
        }
        ComputedFields: never
        Insert: {
          automation_id?: string | null
          body: string
          client_id?: string | null
          created_at?: string | null
          direction?: string | null
          from_number?: string | null
          id?: string
          is_read?: boolean
          media_urls?: string[] | null
          org_id: string
          status?: string | null
          to_number: string
          trip_id?: string | null
          twilio_sid?: string | null
        }
        Update: {
          automation_id?: string | null
          body?: string
          client_id?: string | null
          created_at?: string | null
          direction?: string | null
          from_number?: string | null
          id?: string
          is_read?: boolean
          media_urls?: string[] | null
          org_id?: string
          status?: string | null
          to_number?: string
          trip_id?: string | null
          twilio_sid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sms_log_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "sms_automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_log_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_log_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_log_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      sneak_peek_folders: {
        Row: {
          created_at: string
          folder_id: string
          folder_name: string
          id: string
          org_id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          folder_id: string
          folder_name: string
          id?: string
          org_id: string
          trip_id: string
        }
        Update: {
          created_at?: string
          folder_id?: string
          folder_name?: string
          id?: string
          org_id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sneak_peek_folders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sneak_peek_folders_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: true
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      sneak_peek_vendors: {
        Row: {
          created_at: string
          id: string
          org_id: string
          trip_id: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          trip_id: string
          vendor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          trip_id?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sneak_peek_vendors_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sneak_peek_vendors_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sneak_peek_vendors_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      social_integrations: {
        Row: {
          connected_at: string | null
          created_at: string
          id: string
          is_connected: boolean
          meta_app_id: string | null
          meta_app_secret: string | null
          org_id: string
          page_access_token: string | null
          page_id: string | null
          page_name: string | null
          platform: string
          updated_at: string
          whatsapp_business_account_id: string | null
          whatsapp_phone_number_id: string | null
        }
        ComputedFields: never
        Insert: {
          connected_at?: string | null
          created_at?: string
          id?: string
          is_connected?: boolean
          meta_app_id?: string | null
          meta_app_secret?: string | null
          org_id: string
          page_access_token?: string | null
          page_id?: string | null
          page_name?: string | null
          platform: string
          updated_at?: string
          whatsapp_business_account_id?: string | null
          whatsapp_phone_number_id?: string | null
        }
        Update: {
          connected_at?: string | null
          created_at?: string
          id?: string
          is_connected?: boolean
          meta_app_id?: string | null
          meta_app_secret?: string | null
          org_id?: string
          page_access_token?: string | null
          page_id?: string | null
          page_name?: string | null
          platform?: string
          updated_at?: string
          whatsapp_business_account_id?: string | null
          whatsapp_phone_number_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "social_integrations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_assignments: {
        Row: {
          block_id: string
          created_at: string
          id: string
          note: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          block_id: string
          created_at?: string
          id?: string
          note?: string | null
          user_id: string
        }
        Update: {
          block_id?: string
          created_at?: string
          id?: string
          note?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_assignments_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "itinerary_blocks"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_members: {
        Row: {
          color: string
          created_at: string
          email: string | null
          hourly_rate: number | null
          id: string
          is_active: boolean
          linked_user_id: string | null
          name: string
          notes: string | null
          org_id: string
          phone: string | null
          position: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          email?: string | null
          hourly_rate?: number | null
          id?: string
          is_active?: boolean
          linked_user_id?: string | null
          name: string
          notes?: string | null
          org_id: string
          phone?: string | null
          position?: string | null
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          email?: string | null
          hourly_rate?: number | null
          id?: string
          is_active?: boolean
          linked_user_id?: string | null
          name?: string
          notes?: string | null
          org_id?: string
          phone?: string | null
          position?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      staff_profiles: {
        Row: {
          availability_notes: string | null
          created_at: string
          hourly_rate: number | null
          id: string
          org_id: string
          phone: string | null
          position: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          availability_notes?: string | null
          created_at?: string
          hourly_rate?: number | null
          id?: string
          org_id: string
          phone?: string | null
          position?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          availability_notes?: string | null
          created_at?: string
          hourly_rate?: number | null
          id?: string
          org_id?: string
          phone?: string | null
          position?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_profiles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_shifts: {
        Row: {
          block_id: string | null
          color: string | null
          created_at: string
          end_time: string | null
          id: string
          location: string | null
          notes: string | null
          org_id: string
          shift_date: string
          staff_member_id: string
          start_time: string | null
          title: string | null
          trip_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          block_id?: string | null
          color?: string | null
          created_at?: string
          end_time?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          org_id: string
          shift_date: string
          staff_member_id: string
          start_time?: string | null
          title?: string | null
          trip_id?: string | null
          updated_at?: string
        }
        Update: {
          block_id?: string | null
          color?: string | null
          created_at?: string
          end_time?: string | null
          id?: string
          location?: string | null
          notes?: string | null
          org_id?: string
          shift_date?: string
          staff_member_id?: string
          start_time?: string | null
          title?: string | null
          trip_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_shifts_staff_member_id_fkey"
            columns: ["staff_member_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_timesheets: {
        Row: {
          actual_hours: number | null
          block_id: string | null
          clock_in: string | null
          clock_out: string | null
          created_at: string
          id: string
          notes: string | null
          org_id: string
          scheduled_end: string | null
          scheduled_start: string | null
          status: string
          trip_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actual_hours?: number | null
          block_id?: string | null
          clock_in?: string | null
          clock_out?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          org_id: string
          scheduled_end?: string | null
          scheduled_start?: string | null
          status?: string
          trip_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_hours?: number | null
          block_id?: string | null
          clock_in?: string | null
          clock_out?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          org_id?: string
          scheduled_end?: string | null
          scheduled_start?: string | null
          status?: string
          trip_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_timesheets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_timesheets_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      support_canned_responses: {
        Row: {
          body_html: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          shared: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body_html: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          shared?: boolean
          updated_at?: string
        }
        Update: {
          body_html?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          shared?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      support_csat_ratings: {
        Row: {
          comment: string | null
          id: string
          rating: number
          submitted_at: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          id?: string
          rating: number
          submitted_at?: string
          ticket_id: string
        }
        Update: {
          comment?: string | null
          id?: string
          rating?: number
          submitted_at?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_csat_ratings_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: true
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          org_id: string
          read: boolean
          read_at: string | null
          sender_id: string
          sender_role: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          org_id: string
          read?: boolean
          read_at?: string | null
          sender_id: string
          sender_role: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          org_id?: string
          read?: boolean
          read_at?: string | null
          sender_id?: string
          sender_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      support_rep_assignments: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          org_id: string | null
          partner_id: string | null
          rep_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          org_id?: string | null
          partner_id?: string | null
          rep_user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          org_id?: string | null
          partner_id?: string | null
          rep_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_rep_assignments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_rep_assignments_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      support_reps: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string
          email: string
          id: string
          is_active: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name: string
          email: string
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          email?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      support_sla_policies: {
        Row: {
          created_at: string
          first_response_minutes: number
          id: string
          is_default: boolean
          name: string
          priority: string
          resolution_minutes: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          first_response_minutes?: number
          id?: string
          is_default?: boolean
          name: string
          priority: string
          resolution_minutes?: number
        }
        Update: {
          created_at?: string
          first_response_minutes?: number
          id?: string
          is_default?: boolean
          name?: string
          priority?: string
          resolution_minutes?: number
        }
        Relationships: []
      }
      support_ticket_attachments: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          id: string
          message_id: string | null
          mime_type: string | null
          size_bytes: number | null
          ticket_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          id?: string
          message_id?: string | null
          mime_type?: string | null
          size_bytes?: number | null
          ticket_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          id?: string
          message_id?: string | null
          mime_type?: string | null
          size_bytes?: number | null
          ticket_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "support_ticket_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_ticket_attachments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_ticket_messages: {
        Row: {
          author_email: string | null
          author_name: string | null
          author_role: string
          author_user_id: string | null
          body_html: string
          created_at: string
          email_message_id: string | null
          id: string
          is_internal_note: boolean
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author_email?: string | null
          author_name?: string | null
          author_role: string
          author_user_id?: string | null
          body_html: string
          created_at?: string
          email_message_id?: string | null
          id?: string
          is_internal_note?: boolean
          ticket_id: string
        }
        Update: {
          author_email?: string | null
          author_name?: string | null
          author_role?: string
          author_user_id?: string | null
          body_html?: string
          created_at?: string
          email_message_id?: string | null
          id?: string
          is_internal_note?: boolean
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_rep_id: string | null
          category: string | null
          closed_at: string | null
          created_at: string
          csat_token: string
          description_html: string | null
          external_message_id: string | null
          first_responded_at: string | null
          first_response_due_at: string | null
          id: string
          org_id: string | null
          partner_id: string | null
          priority: string
          requester_email: string
          requester_name: string | null
          requester_role: string
          requester_user_id: string | null
          resolution_due_at: string | null
          resolved_at: string | null
          sla_policy_id: string | null
          source: string
          status: string
          subject: string
          tags: string[]
          ticket_number: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_rep_id?: string | null
          category?: string | null
          closed_at?: string | null
          created_at?: string
          csat_token?: string
          description_html?: string | null
          external_message_id?: string | null
          first_responded_at?: string | null
          first_response_due_at?: string | null
          id?: string
          org_id?: string | null
          partner_id?: string | null
          priority?: string
          requester_email: string
          requester_name?: string | null
          requester_role?: string
          requester_user_id?: string | null
          resolution_due_at?: string | null
          resolved_at?: string | null
          sla_policy_id?: string | null
          source?: string
          status?: string
          subject: string
          tags?: string[]
          ticket_number?: number
          updated_at?: string
        }
        Update: {
          assigned_rep_id?: string | null
          category?: string | null
          closed_at?: string | null
          created_at?: string
          csat_token?: string
          description_html?: string | null
          external_message_id?: string | null
          first_responded_at?: string | null
          first_response_due_at?: string | null
          id?: string
          org_id?: string | null
          partner_id?: string | null
          priority?: string
          requester_email?: string
          requester_name?: string | null
          requester_role?: string
          requester_user_id?: string | null
          resolution_due_at?: string | null
          resolved_at?: string | null
          sla_policy_id?: string | null
          source?: string
          status?: string
          subject?: string
          tags?: string[]
          ticket_number?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_sla_policy_id_fkey"
            columns: ["sla_policy_id"]
            isOneToOne: false
            referencedRelation: "support_sla_policies"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      system_email_definitions: {
        Row: {
          available_tokens: NonNullable<Json>
          category: string
          created_at: string
          default_body_html: string
          default_subject: string
          description: string | null
          key: string
          label: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          available_tokens?: NonNullable<Json>
          category: string
          created_at?: string
          default_body_html: string
          default_subject: string
          description?: string | null
          key: string
          label: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          available_tokens?: NonNullable<Json>
          category?: string
          created_at?: string
          default_body_html?: string
          default_subject?: string
          description?: string | null
          key?: string
          label?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      system_email_settings: {
        Row: {
          body_html: string | null
          created_at: string
          email_key: string
          enabled: boolean
          id: string
          org_id: string
          subject: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body_html?: string | null
          created_at?: string
          email_key: string
          enabled?: boolean
          id?: string
          org_id: string
          subject?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body_html?: string | null
          created_at?: string
          email_key?: string
          enabled?: boolean
          id?: string
          org_id?: string
          subject?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "system_email_settings_email_key_fkey"
            columns: ["email_key"]
            isOneToOne: false
            referencedRelation: "system_email_definitions"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "system_email_settings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      system_memos: {
        Row: {
          body: string | null
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          is_active: boolean
          priority: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          priority?: string
          title: string
        }
        Update: {
          body?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          priority?: string
          title?: string
        }
        Relationships: []
      }
      tag_groups: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          org_id: string
          scope: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          org_id: string
          scope?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          scope?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tag_groups_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          color: string | null
          created_at: string
          group_id: string | null
          group_name: string | null
          id: string
          name: string
          org_id: string
          scope: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          group_id?: string | null
          group_name?: string | null
          id?: string
          name: string
          org_id: string
          scope?: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          group_id?: string | null
          group_name?: string | null
          id?: string
          name?: string
          org_id?: string
          scope?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tags_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "tag_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tags_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      template_categories: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          org_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          org_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_categories_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      todo_lists: {
        Row: {
          color: string | null
          created_at: string
          created_by: string
          icon: string | null
          id: string
          list_type: string
          name: string
          org_id: string
          sort_order: number
          system_key: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          created_by: string
          icon?: string | null
          id?: string
          list_type?: string
          name: string
          org_id: string
          sort_order?: number
          system_key?: string | null
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          created_by?: string
          icon?: string | null
          id?: string
          list_type?: string
          name?: string
          org_id?: string
          sort_order?: number
          system_key?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "todo_lists_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      todo_notes: {
        Row: {
          content: string
          created_at: string
          id: string
          todo_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          todo_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          todo_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "todo_notes_todo_id_fkey"
            columns: ["todo_id"]
            isOneToOne: false
            referencedRelation: "todos"
            referencedColumns: ["id"]
          },
        ]
      }
      todos: {
        Row: {
          action_body: string | null
          action_recipient: string | null
          action_subject: string | null
          action_type: string | null
          assigned_to: string | null
          batch_count: number
          client_id: string | null
          completed_at: string | null
          completion_notes: string | null
          created_at: string
          created_by: string
          description: string | null
          due_date: string | null
          flow_step_id: string | null
          id: string
          list_id: string | null
          org_id: string
          parent_todo_id: string | null
          priority: Database["public"]["Enums"]["todo_priority"]
          source: string | null
          status: Database["public"]["Enums"]["todo_status"]
          title: string
          trip_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_body?: string | null
          action_recipient?: string | null
          action_subject?: string | null
          action_type?: string | null
          assigned_to?: string | null
          batch_count?: number
          client_id?: string | null
          completed_at?: string | null
          completion_notes?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          due_date?: string | null
          flow_step_id?: string | null
          id?: string
          list_id?: string | null
          org_id: string
          parent_todo_id?: string | null
          priority?: Database["public"]["Enums"]["todo_priority"]
          source?: string | null
          status?: Database["public"]["Enums"]["todo_status"]
          title: string
          trip_id?: string | null
          updated_at?: string
        }
        Update: {
          action_body?: string | null
          action_recipient?: string | null
          action_subject?: string | null
          action_type?: string | null
          assigned_to?: string | null
          batch_count?: number
          client_id?: string | null
          completed_at?: string | null
          completion_notes?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          due_date?: string | null
          flow_step_id?: string | null
          id?: string
          list_id?: string | null
          org_id?: string
          parent_todo_id?: string | null
          priority?: Database["public"]["Enums"]["todo_priority"]
          source?: string | null
          status?: Database["public"]["Enums"]["todo_status"]
          title?: string
          trip_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "todos_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "todos_flow_step_id_fkey"
            columns: ["flow_step_id"]
            isOneToOne: false
            referencedRelation: "flow_steps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "todos_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "todo_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "todos_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "todos_parent_todo_id_fkey"
            columns: ["parent_todo_id"]
            isOneToOne: false
            referencedRelation: "todos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "todos_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trial_login_alerts: {
        Row: {
          created_at: string
          id: string
          org_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      trip_category_targets: {
        Row: {
          category: string
          created_at: string
          id: string
          target_amount: number
          trip_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id?: string
          target_amount?: number
          trip_id: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          target_amount?: number
          trip_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_category_targets_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_clients: {
        Row: {
          client_id: string
          created_at: string
          id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          trip_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_clients_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_clients_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_file_folders: {
        Row: {
          created_at: string
          folder_id: string
          folder_name: string | null
          id: string
          org_id: string
          provider: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          folder_id: string
          folder_name?: string | null
          id?: string
          org_id: string
          provider?: string
          trip_id: string
        }
        Update: {
          created_at?: string
          folder_id?: string
          folder_name?: string | null
          id?: string
          org_id?: string
          provider?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_file_folders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_file_folders_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_files: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          trip_id: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          trip_id: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          trip_id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_files_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_forms: {
        Row: {
          created_at: string
          due_date: string | null
          form_id: string
          id: string
          trip_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          due_date?: string | null
          form_id: string
          id?: string
          trip_id: string
        }
        Update: {
          created_at?: string
          due_date?: string | null
          form_id?: string
          id?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_forms_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "forms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_forms_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_updates: {
        Row: {
          content: string | null
          created_at: string
          id: string
          title: string
          trip_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          created_at?: string
          id?: string
          title: string
          trip_id: string
          user_id: string
        }
        Update: {
          content?: string | null
          created_at?: string
          id?: string
          title?: string
          trip_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_updates_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_vendor_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          note: string | null
          paid_at: string
          receipt_filename: string | null
          receipt_url: string | null
          trip_vendor_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          note?: string | null
          paid_at?: string
          receipt_filename?: string | null
          receipt_url?: string | null
          trip_vendor_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          note?: string | null
          paid_at?: string
          receipt_filename?: string | null
          receipt_url?: string | null
          trip_vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_vendor_payments_trip_vendor_id_fkey"
            columns: ["trip_vendor_id"]
            isOneToOne: false
            referencedRelation: "trip_vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_vendors: {
        Row: {
          balance_due_date: string | null
          category: string | null
          charge_mgmt_fee: boolean
          confirmation_number: string | null
          cost: number | null
          created_at: string
          deposit_amount: number | null
          estimated_budget: number | null
          extras: number | null
          id: string
          item_name: string | null
          notes: string | null
          trip_id: string
          updated_at: string
          vendor_id: string | null
        }
        ComputedFields: never
        Insert: {
          balance_due_date?: string | null
          category?: string | null
          charge_mgmt_fee?: boolean
          confirmation_number?: string | null
          cost?: number | null
          created_at?: string
          deposit_amount?: number | null
          estimated_budget?: number | null
          extras?: number | null
          id?: string
          item_name?: string | null
          notes?: string | null
          trip_id: string
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          balance_due_date?: string | null
          category?: string | null
          charge_mgmt_fee?: boolean
          confirmation_number?: string | null
          cost?: number | null
          created_at?: string
          deposit_amount?: number | null
          estimated_budget?: number | null
          extras?: number | null
          id?: string
          item_name?: string | null
          notes?: string | null
          trip_id?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trip_vendors_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_vendors_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          brand_preset_id: string | null
          budget: number | null
          client_id: string
          cover_photo_position: number
          cover_photo_url: string | null
          created_at: string
          destination: string | null
          end_date: string | null
          event_type_id: string | null
          id: string
          mgmt_fee_enabled: boolean
          name: string
          notes: string | null
          org_id: string | null
          package_type: string | null
          profile_photo_url: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["trip_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_preset_id?: string | null
          budget?: number | null
          client_id: string
          cover_photo_position?: number
          cover_photo_url?: string | null
          created_at?: string
          destination?: string | null
          end_date?: string | null
          event_type_id?: string | null
          id?: string
          mgmt_fee_enabled?: boolean
          name: string
          notes?: string | null
          org_id?: string | null
          package_type?: string | null
          profile_photo_url?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["trip_status"]
          updated_at?: string
        }
        Update: {
          brand_preset_id?: string | null
          budget?: number | null
          client_id?: string
          cover_photo_position?: number
          cover_photo_url?: string | null
          created_at?: string
          destination?: string | null
          end_date?: string | null
          event_type_id?: string | null
          id?: string
          mgmt_fee_enabled?: boolean
          name?: string
          notes?: string | null
          org_id?: string | null
          package_type?: string | null
          profile_photo_url?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["trip_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trips_brand_preset_id_fkey"
            columns: ["brand_preset_id"]
            isOneToOne: false
            referencedRelation: "persona_presets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_event_type_id_fkey"
            columns: ["event_type_id"]
            isOneToOne: false
            referencedRelation: "event_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      tv_devices: {
        Row: {
          board_id: string | null
          created_at: string
          device_token_hash: string | null
          id: string
          last_seen_at: string | null
          name: string | null
          org_id: string | null
          paired_at: string | null
          pairing_code: string | null
          pairing_expires_at: string | null
          revoked_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          board_id?: string | null
          created_at?: string
          device_token_hash?: string | null
          id?: string
          last_seen_at?: string | null
          name?: string | null
          org_id?: string | null
          paired_at?: string | null
          pairing_code?: string | null
          pairing_expires_at?: string | null
          revoked_at?: string | null
          updated_at?: string
        }
        Update: {
          board_id?: string | null
          created_at?: string
          device_token_hash?: string | null
          id?: string
          last_seen_at?: string | null
          name?: string | null
          org_id?: string | null
          paired_at?: string | null
          pairing_code?: string | null
          pairing_expires_at?: string | null
          revoked_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tv_devices_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "tv_goal_boards"
            referencedColumns: ["id"]
          },
        ]
      }
      tv_goal_boards: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          org_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          org_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      tv_goals: {
        Row: {
          board_id: string
          color_theme: string
          created_at: string
          custom_from: string | null
          custom_to: string | null
          id: string
          name: string
          org_id: string
          period: string
          saved_filter_id: string | null
          sort_order: number
          target: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          board_id: string
          color_theme?: string
          created_at?: string
          custom_from?: string | null
          custom_to?: string | null
          id?: string
          name: string
          org_id: string
          period?: string
          saved_filter_id?: string | null
          sort_order?: number
          target?: number
          updated_at?: string
        }
        Update: {
          board_id?: string
          color_theme?: string
          created_at?: string
          custom_from?: string | null
          custom_to?: string | null
          id?: string
          name?: string
          org_id?: string
          period?: string
          saved_filter_id?: string | null
          sort_order?: number
          target?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tv_goals_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "tv_goal_boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tv_goals_saved_filter_id_fkey"
            columns: ["saved_filter_id"]
            isOneToOne: false
            referencedRelation: "saved_filters"
            referencedColumns: ["id"]
          },
        ]
      }
      user_card_preferences: {
        Row: {
          hidden_cards: NonNullable<Json>
          id: string
          page: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          hidden_cards?: NonNullable<Json>
          id?: string
          page: string
          updated_at?: string
          user_id: string
        }
        Update: {
          hidden_cards?: NonNullable<Json>
          id?: string
          page?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          org_id: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          org_id?: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          org_id?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_categories: {
        Row: {
          color: string
          created_at: string
          icon: string
          id: string
          name: string
          org_id: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          icon?: string
          id?: string
          name: string
          org_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          icon?: string
          id?: string
          name?: string
          org_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_categories_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_communications: {
        Row: {
          comm_date: string
          comm_type: Database["public"]["Enums"]["comm_type"]
          created_at: string
          id: string
          notes: string | null
          subject: string | null
          trip_id: string | null
          user_id: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          comm_date?: string
          comm_type?: Database["public"]["Enums"]["comm_type"]
          created_at?: string
          id?: string
          notes?: string | null
          subject?: string | null
          trip_id?: string | null
          user_id: string
          vendor_id: string
        }
        Update: {
          comm_date?: string
          comm_type?: Database["public"]["Enums"]["comm_type"]
          created_at?: string
          id?: string
          notes?: string | null
          subject?: string | null
          trip_id?: string | null
          user_id?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_communications_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_communications_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_contacts: {
        Row: {
          client_id: string
          created_at: string
          id: string
          is_primary: boolean
          org_id: string | null
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          is_primary?: boolean
          org_id?: string | null
          vendor_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          is_primary?: boolean
          org_id?: string | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_contacts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_contacts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_contacts_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_files: {
        Row: {
          comm_id: string | null
          created_at: string
          file_name: string
          file_path: string
          id: string
          uploaded_by: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          comm_id?: string | null
          created_at?: string
          file_name: string
          file_path: string
          id?: string
          uploaded_by: string
          vendor_id: string
        }
        Update: {
          comm_id?: string | null
          created_at?: string
          file_name?: string
          file_path?: string
          id?: string
          uploaded_by?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_files_comm_id_fkey"
            columns: ["comm_id"]
            isOneToOne: false
            referencedRelation: "vendor_communications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_files_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_ratings: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          rating: number
          trip_id: string
          trip_vendor_id: string
          user_id: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          rating: number
          trip_id: string
          trip_vendor_id: string
          user_id: string
          vendor_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          rating?: number
          trip_id?: string
          trip_vendor_id?: string
          user_id?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_ratings_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_ratings_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_rooms: {
        Row: {
          canvas_data: Json | null
          created_at: string
          height_ft: number
          id: string
          name: string
          sort_order: number
          updated_at: string
          vendor_id: string
          width_ft: number
        }
        ComputedFields: never
        Insert: {
          canvas_data?: Json | null
          created_at?: string
          height_ft?: number
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
          vendor_id: string
          width_ft?: number
        }
        Update: {
          canvas_data?: Json | null
          created_at?: string
          height_ft?: number
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
          vendor_id?: string
          width_ft?: number
        }
        Relationships: [
          {
            foreignKeyName: "vendor_rooms_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_tags: {
        Row: {
          created_at: string
          id: string
          tag_id: string
          vendor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          tag_id: string
          vendor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          tag_id?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_tags_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendors: {
        Row: {
          address: string | null
          category: string | null
          created_at: string
          email: string | null
          facebook: string | null
          google_rating: number | null
          has_portal_access: boolean
          hours: string | null
          id: string
          instagram: string | null
          is_read: boolean | null
          latitude: number | null
          lead_source: string | null
          linkedin: string | null
          longitude: number | null
          name: string
          notes: string | null
          org_id: string | null
          phone: string | null
          primary_contact: string | null
          tiktok: string | null
          updated_at: string
          user_id: string | null
          vendor_type: string
          website: string | null
          x_handle: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          category?: string | null
          created_at?: string
          email?: string | null
          facebook?: string | null
          google_rating?: number | null
          has_portal_access?: boolean
          hours?: string | null
          id?: string
          instagram?: string | null
          is_read?: boolean | null
          latitude?: number | null
          lead_source?: string | null
          linkedin?: string | null
          longitude?: number | null
          name: string
          notes?: string | null
          org_id?: string | null
          phone?: string | null
          primary_contact?: string | null
          tiktok?: string | null
          updated_at?: string
          user_id?: string | null
          vendor_type?: string
          website?: string | null
          x_handle?: string | null
        }
        Update: {
          address?: string | null
          category?: string | null
          created_at?: string
          email?: string | null
          facebook?: string | null
          google_rating?: number | null
          has_portal_access?: boolean
          hours?: string | null
          id?: string
          instagram?: string | null
          is_read?: boolean | null
          latitude?: number | null
          lead_source?: string | null
          linkedin?: string | null
          longitude?: number | null
          name?: string
          notes?: string | null
          org_id?: string | null
          phone?: string | null
          primary_contact?: string | null
          tiktok?: string | null
          updated_at?: string
          user_id?: string | null
          vendor_type?: string
          website?: string | null
          x_handle?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendors_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      voicemail_schedules: {
        Row: {
          audio_path: string | null
          audio_url: string | null
          created_at: string
          days_of_week: number[]
          end_time: string
          id: string
          is_active: boolean
          is_default: boolean
          name: string
          org_id: string
          priority: number
          ring_phones: boolean
          start_time: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audio_path?: string | null
          audio_url?: string | null
          created_at?: string
          days_of_week?: number[]
          end_time?: string
          id?: string
          is_active?: boolean
          is_default?: boolean
          name: string
          org_id: string
          priority?: number
          ring_phones?: boolean
          start_time?: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          audio_path?: string | null
          audio_url?: string | null
          created_at?: string
          days_of_week?: number[]
          end_time?: string
          id?: string
          is_active?: boolean
          is_default?: boolean
          name?: string
          org_id?: string
          priority?: number
          ring_phones?: boolean
          start_time?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "voicemail_schedules_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      voicemails: {
        Row: {
          client_id: string | null
          created_at: string
          from_number: string
          id: string
          is_read: boolean
          org_id: string
          recording_duration: number | null
          recording_url: string | null
          to_number: string | null
          twilio_call_sid: string | null
          twilio_recording_sid: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          from_number: string
          id?: string
          is_read?: boolean
          org_id: string
          recording_duration?: number | null
          recording_url?: string | null
          to_number?: string | null
          twilio_call_sid?: string | null
          twilio_recording_sid?: string | null
        }
        Update: {
          client_id?: string | null
          created_at?: string
          from_number?: string
          id?: string
          is_read?: boolean
          org_id?: string
          recording_duration?: number | null
          recording_url?: string | null
          to_number?: string | null
          twilio_call_sid?: string | null
          twilio_recording_sid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "voicemails_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voicemails_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      vow_submissions: {
        Row: {
          created_at: string
          id: string
          org_id: string
          partner_label: string
          submission_token: string
          submitted_at: string | null
          trip_id: string
          updated_at: string
          viewed_by_officiant_at: string | null
          vow_text: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          partner_label: string
          submission_token?: string
          submitted_at?: string | null
          trip_id: string
          updated_at?: string
          viewed_by_officiant_at?: string | null
          vow_text?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          partner_label?: string
          submission_token?: string
          submitted_at?: string | null
          trip_id?: string
          updated_at?: string
          viewed_by_officiant_at?: string | null
          vow_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vow_submissions_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_keys: {
        Row: {
          api_key: string
          created_at: string
          form_source_id: string | null
          id: string
          is_active: boolean
          label: string
          org_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          api_key?: string
          created_at?: string
          form_source_id?: string | null
          id?: string
          is_active?: boolean
          label?: string
          org_id: string
          updated_at?: string
        }
        Update: {
          api_key?: string
          created_at?: string
          form_source_id?: string | null
          id?: string
          is_active?: boolean
          label?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_keys_form_source_id_fkey"
            columns: ["form_source_id"]
            isOneToOne: false
            referencedRelation: "form_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webhook_keys_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      wedding_websites: {
        Row: {
          about_text: string | null
          client_id: string
          color_accent: string | null
          couple_names: string
          created_at: string
          faq_items: Json | null
          font_pair: string | null
          gallery_images: Json | null
          hero_image_url: string | null
          id: string
          is_published: boolean | null
          org_id: string | null
          password: string | null
          registry_items: Json | null
          sections: Json | null
          slug: string
          template: string
          travel_suggestions: Json | null
          trip_id: string | null
          updated_at: string
          venue_address: string | null
          venue_name: string | null
          wedding_date: string | null
        }
        ComputedFields: never
        Insert: {
          about_text?: string | null
          client_id: string
          color_accent?: string | null
          couple_names?: string
          created_at?: string
          faq_items?: Json | null
          font_pair?: string | null
          gallery_images?: Json | null
          hero_image_url?: string | null
          id?: string
          is_published?: boolean | null
          org_id?: string | null
          password?: string | null
          registry_items?: Json | null
          sections?: Json | null
          slug: string
          template?: string
          travel_suggestions?: Json | null
          trip_id?: string | null
          updated_at?: string
          venue_address?: string | null
          venue_name?: string | null
          wedding_date?: string | null
        }
        Update: {
          about_text?: string | null
          client_id?: string
          color_accent?: string | null
          couple_names?: string
          created_at?: string
          faq_items?: Json | null
          font_pair?: string | null
          gallery_images?: Json | null
          hero_image_url?: string | null
          id?: string
          is_published?: boolean | null
          org_id?: string | null
          password?: string | null
          registry_items?: Json | null
          sections?: Json | null
          slug?: string
          template?: string
          travel_suggestions?: Json | null
          trip_id?: string | null
          updated_at?: string
          venue_address?: string | null
          venue_name?: string | null
          wedding_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wedding_websites_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wedding_websites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wedding_websites_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      white_glove_requests: {
        Row: {
          completed_at: string | null
          created_at: string
          data_types: string[]
          files: NonNullable<Json>
          id: string
          import_summary: Json | null
          notes: string | null
          org_id: string
          source_system: string
          status: string
          submitted_by: string | null
          updated_at: string
          wants_us_to_export: boolean
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          data_types?: string[]
          files?: NonNullable<Json>
          id?: string
          import_summary?: Json | null
          notes?: string | null
          org_id: string
          source_system?: string
          status?: string
          submitted_by?: string | null
          updated_at?: string
          wants_us_to_export?: boolean
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          data_types?: string[]
          files?: NonNullable<Json>
          id?: string
          import_summary?: Json | null
          notes?: string | null
          org_id?: string
          source_system?: string
          status?: string
          submitted_by?: string | null
          updated_at?: string
          wants_us_to_export?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "white_glove_requests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      widget_configs: {
        Row: {
          created_at: string
          custom_fields: NonNullable<Json>
          icon_type: string
          id: string
          org_id: string
          position: string
          primary_color: string
          updated_at: string
          welcome_message: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_fields?: NonNullable<Json>
          icon_type?: string
          id?: string
          org_id: string
          position?: string
          primary_color?: string
          updated_at?: string
          welcome_message?: string
        }
        Update: {
          created_at?: string
          custom_fields?: NonNullable<Json>
          icon_type?: string
          id?: string
          org_id?: string
          position?: string
          primary_color?: string
          updated_at?: string
          welcome_message?: string
        }
        Relationships: [
          {
            foreignKeyName: "widget_configs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      writeoff_settings: {
        Row: {
          created_at: string
          home_enabled: boolean
          home_insurance_monthly: number | null
          home_office_sqft: number | null
          home_other_monthly: number | null
          home_rent_monthly: number | null
          home_total_sqft: number | null
          home_utilities_monthly: number | null
          id: string
          org_id: string
          other_items: NonNullable<Json>
          updated_at: string
          vehicle_business_miles: number | null
          vehicle_enabled: boolean
          vehicle_gas_monthly: number | null
          vehicle_insurance_monthly: number | null
          vehicle_maintenance_monthly: number | null
          vehicle_payment_monthly: number | null
          vehicle_total_miles: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          home_enabled?: boolean
          home_insurance_monthly?: number | null
          home_office_sqft?: number | null
          home_other_monthly?: number | null
          home_rent_monthly?: number | null
          home_total_sqft?: number | null
          home_utilities_monthly?: number | null
          id?: string
          org_id: string
          other_items?: NonNullable<Json>
          updated_at?: string
          vehicle_business_miles?: number | null
          vehicle_enabled?: boolean
          vehicle_gas_monthly?: number | null
          vehicle_insurance_monthly?: number | null
          vehicle_maintenance_monthly?: number | null
          vehicle_payment_monthly?: number | null
          vehicle_total_miles?: number | null
        }
        Update: {
          created_at?: string
          home_enabled?: boolean
          home_insurance_monthly?: number | null
          home_office_sqft?: number | null
          home_other_monthly?: number | null
          home_rent_monthly?: number | null
          home_total_sqft?: number | null
          home_utilities_monthly?: number | null
          id?: string
          org_id?: string
          other_items?: NonNullable<Json>
          updated_at?: string
          vehicle_business_miles?: number | null
          vehicle_enabled?: boolean
          vehicle_gas_monthly?: number | null
          vehicle_insurance_monthly?: number | null
          vehicle_maintenance_monthly?: number | null
          vehicle_payment_monthly?: number | null
          vehicle_total_miles?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "writeoff_settings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      xero_pending_syncs: {
        Row: {
          action: string
          amount: number | null
          approved_at: string | null
          approved_by: string | null
          attempts: number
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          last_error: string | null
          org_id: string
          processed_at: string | null
          status: string
          summary: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action?: string
          amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          attempts?: number
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          last_error?: string | null
          org_id: string
          processed_at?: string | null
          status?: string
          summary?: string | null
          updated_at?: string
        }
        Update: {
          action?: string
          amount?: number | null
          approved_at?: string | null
          approved_by?: string | null
          attempts?: number
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          last_error?: string | null
          org_id?: string
          processed_at?: string | null
          status?: string
          summary?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      xero_sync_log: {
        Row: {
          created_at: string
          direction: string
          entity_id: string | null
          entity_type: string
          id: string
          message: string | null
          org_id: string
          status: string
          xero_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          direction: string
          entity_id?: string | null
          entity_type: string
          id?: string
          message?: string | null
          org_id: string
          status: string
          xero_id?: string | null
        }
        Update: {
          created_at?: string
          direction?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          message?: string | null
          org_id?: string
          status?: string
          xero_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_owns_block: { Args: { _block_id: string }; Returns: boolean }
      admin_owns_block_event: {
        Args: { _block_event_id: string }
        Returns: boolean
      }
      admin_owns_trip: { Args: { _trip_id: string }; Returns: boolean }
      can_access_shared_email_account: {
        Args: { _account_id: string }
        Returns: boolean
      }
      can_manage_profile: { Args: { _profile_id: string }; Returns: boolean }
      can_view_profile: { Args: { _profile_id: string }; Returns: boolean }
      claim_batch_recipients: {
        Args: { p_batch_id: string; p_limit: number }
        Returns: {
          id: string
        }[]
      }
      client_has_proof_image_access: {
        Args: { _proof_image_id: string }
        Returns: boolean
      }
      client_has_proof_set_access: {
        Args: { _proof_set_id: string }
        Returns: boolean
      }
      client_has_trip_access: { Args: { _trip_id: string }; Returns: boolean }
      client_owns_client_record: {
        Args: { _client_id: string }
        Returns: boolean
      }
      confirm_public_shift_claim: { Args: { _token: string }; Returns: Json }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      generate_inbound_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_active_beta_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_admin_dashboard_stats: { Args: { p_org_id: string }; Returns: Json }
      get_all_auth_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          email_confirmed_at: string
          id: string
          last_sign_in_at: string
        }[]
      }
      get_batch_top_links: {
        Args: { p_batch_id: string }
        Returns: {
          click_count: number
          clicked_url: string
          unique_recipients: number
        }[]
      }
      get_client_id_for_user: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_flow_step_run_counts: {
        Args: { _flow_id: string }
        Returns: {
          cnt: number
          status: Database["public"]["Enums"]["flow_step_run_status"]
          step_id: string
        }[]
      }
      get_org_branding: {
        Args: { _org_id: string }
        Returns: {
          brand_color: string
          id: string
          logo_url: string
          name: string
          slug: string
        }[]
      }
      get_org_by_inbound_id: { Args: { _inbound_id: string }; Returns: string }
      get_org_partner_ids: { Args: { _org_id: string }; Returns: string[] }
      get_org_payment_key_status: {
        Args: { _provider: string }
        Returns: {
          environment: string
          has_key: boolean
          is_valid: boolean
          location_id: string
          updated_at: string
        }[]
      }
      get_partner_membership: {
        Args: { _email: string }
        Returns: {
          badge_color: string
          badge_label: string
          discount_count: number
          discount_percent: number
          discount_unit: string
          info_description: string
          info_title: string
          logo_url: string
          member_status: string
          name: string
          partner_id: string
          slug: string
        }[]
      }
      get_partner_referral_stats: {
        Args: { _partner_id: string }
        Returns: Json
      }
      get_proposal_by_token: { Args: { _token: string }; Returns: Json }
      get_public_known_issues: {
        Args: Record<PropertyKey, never>
        Returns: {
          admin_description: string
          admin_title: string
          estimated_fix_date: string
          id: string
          report_count: number
          status: string
          subject: string
        }[]
      }
      get_public_open_shifts: { Args: { _token: string }; Returns: Json }
      get_published_blog_posts: {
        Args: Record<PropertyKey, never>
        Returns: {
          published_at: string
          slug: string
          updated_at: string
        }[]
      }
      get_rental_item_available_qty: {
        Args: {
          p_delivery_date: string
          p_exclude_order_id?: string
          p_inventory_item_id: string
          p_pickup_date: string
        }
        Returns: number
      }
      get_script_approval_by_token: {
        Args: { _token: string }
        Returns: {
          approved_at: string
          approved_by_name: string
          declined_at: string
          id: string
          script_snapshot_html: string
          trip_id: string
        }[]
      }
      get_staff_org_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_user_admin_orgs: {
        Args: Record<PropertyKey, never>
        Returns: {
          brand_color: string
          logo_url: string
          name: string
          org_id: string
          slug: string
        }[]
      }
      get_user_org_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_user_partner_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_users_last_sign_in: {
        Args: { user_ids: string[] }
        Returns: {
          last_sign_in_at: string
          user_id: string
        }[]
      }
      get_vendor_ids_for_user: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      get_vow_submission_meta: {
        Args: { _token: string }
        Returns: {
          has_submission: boolean
          partner_label: string
        }[]
      }
      get_xero_connection_status: {
        Args: { _org_id: string }
        Returns: {
          available_tenants: Json
          base_currency: string
          connected: boolean
          connected_email: string
          last_error: string
          last_sync_at: string
          push_expenses: boolean
          status: string
          sync_mode: string
          tenant_id: string
          tenant_name: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_beta_bug_count: {
        Args: { tester_id: string }
        Returns: undefined
      }
      increment_known_issue_count: {
        Args: { issue_id: string }
        Returns: undefined
      }
      increment_post_views: { Args: { _slug: string }; Returns: undefined }
      invoke_edge_function: {
        Args: { _fn_name: string; _payload: Json }
        Returns: number
      }
      is_active_partner_member: {
        Args: { _email: string; _partner_id: string }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_partner_admin_of: { Args: { _partner_id: string }; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_vendor: { Args: Record<PropertyKey, never>; Returns: boolean }
      mark_proposal_viewed: { Args: { _token: string }; Returns: undefined }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      rsvp_add_plus_one: {
        Args: {
          _category?: string
          _email: string
          _event_id: string
          _parent_guest_id: string
          _plus_one_name: string
        }
        Returns: string
      }
      rsvp_lookup: {
        Args: { _email: string; _event_id: string }
        Returns: {
          category: string
          custom_fields: Json
          email: string
          event_id: string
          id: string
          name: string
          notes: string
          plus_one_allowed: boolean
          plus_one_id: string
          plus_one_name: string
          status: string
        }[]
      }
      rsvp_remove_plus_one: {
        Args: { _email: string; _parent_guest_id: string; _plus_one_id: string }
        Returns: undefined
      }
      rsvp_update: {
        Args: { _email: string; _guest_id: string; _updates: Json }
        Returns: undefined
      }
      seed_default_budget_categories: {
        Args: { _org_id: string }
        Returns: undefined
      }
      set_active_org_id: { Args: { _org_id: string }; Returns: undefined }
      staff_has_trip_access: { Args: { p_trip_id: string }; Returns: boolean }
      submit_proposal_decision: {
        Args: {
          _decision: string
          _name?: string
          _reason?: string
          _token: string
        }
        Returns: undefined
      }
      submit_public_shift_claim: {
        Args: {
          _notes: string
          _shift_id: string
          _staff_member_id: string
          _token: string
        }
        Returns: Json
      }
      submit_script_decision: {
        Args: {
          _decision: string
          _name: string
          _reason?: string
          _token: string
        }
        Returns: undefined
      }
      submit_vow: {
        Args: { _token: string; _vow_text: string }
        Returns: undefined
      }
      support_is_rep: { Args: { _uid: string }; Returns: boolean }
      support_resolve_rep: { Args: { _org_id: string }; Returns: string }
      support_submit_csat: {
        Args: { _comment: string; _rating: number; _token: string }
        Returns: undefined
      }
      sync_partner_membership_link: {
        Args: { _org_id: string }
        Returns: string
      }
      toggle_proposal_addon: {
        Args: { _accepted: boolean; _line_item_id: string; _token: string }
        Returns: undefined
      }
      user_is_admin_of_org: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      vendor_has_block_trip_access: {
        Args: { p_trip_id: string }
        Returns: boolean
      }
      vendor_has_trip_access: { Args: { p_trip_id: string }; Returns: boolean }
    }
    Enums: {
      app_role:
        | "admin"
        | "client"
        | "super_admin"
        | "vendor"
        | "staff"
        | "referrer"
        | "partner_admin"
      comm_type:
        | "email"
        | "call"
        | "text"
        | "other"
        | "voicemail"
        | "linkedin"
        | "x"
        | "facebook"
        | "instagram"
      flow_action_type:
        | "email"
        | "sms"
        | "phone"
        | "todo"
        | "update_contact"
        | "add_tag"
        | "auto_email"
        | "webhook"
        | "auto_sms"
        | "router"
        | "delay"
        | "remove_tag"
        | "change_lead_type"
        | "change_pipeline_stage"
        | "send_push"
        | "assign_member"
        | "add_note"
        | "create_event"
        | "send_booking_link"
      flow_enrollment_status: "active" | "completed" | "cancelled" | "exited"
      flow_status: "draft" | "live"
      flow_step_run_status:
        | "scheduled"
        | "completed"
        | "skipped"
        | "failed"
        | "processing"
      flow_trigger_entity:
        | "contact"
        | "vendor"
        | "event"
        | "staff"
        | "payment"
        | "form_submission"
        | "task"
        | "client_portal"
        | "form"
        | "system"
      flow_trigger_event:
        | "created"
        | "tag_added"
        | "event_date"
        | "type_changed"
        | "payment_created"
        | "payment_paid"
        | "form_submitted"
        | "date_reached"
        | "call_missed"
        | "pipeline_changed"
        | "assigned"
        | "review_submitted"
        | "doc_expiring"
        | "days_before"
        | "days_after"
        | "date_changed"
        | "status_changed"
        | "contact_added"
        | "vendor_added"
        | "todo_due"
        | "completed"
        | "message_received"
        | "guest_list_updated"
        | "rsvp_received"
        | "seating_updated"
        | "file_uploaded"
        | "agreement_signed"
        | "proof_approved"
        | "proof_rejected"
        | "invoice_created"
        | "payment_received"
        | "invoice_overdue"
        | "installment_due"
        | "webhook_received"
        | "scheduled_timer"
        | "appointment_booked"
        | "appointment_updated"
        | "appointment_cancelled"
        | "appointment_days_before"
      item_note_type: "important" | "update" | "general"
      itinerary_category:
        | "dining"
        | "activity"
        | "transport"
        | "accommodation"
        | "other"
      payment_status: "pending" | "paid" | "refunded" | "failed"
      pdf_target:
        | "itinerary_admin"
        | "itinerary_client"
        | "itinerary_vendor"
        | "budget_report"
      todo_priority: "low" | "medium" | "high" | "urgent"
      todo_status: "open" | "in_progress" | "done" | "cancelled"
      trip_status:
        | "draft"
        | "published"
        | "editing"
        | "complete"
        | "inquiry"
        | "booking"
        | "booked"
        | "cancelled"
        | "lost"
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
        "admin",
        "client",
        "super_admin",
        "vendor",
        "staff",
        "referrer",
        "partner_admin",
      ],
      comm_type: [
        "email",
        "call",
        "text",
        "other",
        "voicemail",
        "linkedin",
        "x",
        "facebook",
        "instagram",
      ],
      flow_action_type: [
        "email",
        "sms",
        "phone",
        "todo",
        "update_contact",
        "add_tag",
        "auto_email",
        "webhook",
        "auto_sms",
        "router",
        "delay",
        "remove_tag",
        "change_lead_type",
        "change_pipeline_stage",
        "send_push",
        "assign_member",
        "add_note",
        "create_event",
        "send_booking_link",
      ],
      flow_enrollment_status: ["active", "completed", "cancelled", "exited"],
      flow_status: ["draft", "live"],
      flow_step_run_status: [
        "scheduled",
        "completed",
        "skipped",
        "failed",
        "processing",
      ],
      flow_trigger_entity: [
        "contact",
        "vendor",
        "event",
        "staff",
        "payment",
        "form_submission",
        "task",
        "client_portal",
        "form",
        "system",
      ],
      flow_trigger_event: [
        "created",
        "tag_added",
        "event_date",
        "type_changed",
        "payment_created",
        "payment_paid",
        "form_submitted",
        "date_reached",
        "call_missed",
        "pipeline_changed",
        "assigned",
        "review_submitted",
        "doc_expiring",
        "days_before",
        "days_after",
        "date_changed",
        "status_changed",
        "contact_added",
        "vendor_added",
        "todo_due",
        "completed",
        "message_received",
        "guest_list_updated",
        "rsvp_received",
        "seating_updated",
        "file_uploaded",
        "agreement_signed",
        "proof_approved",
        "proof_rejected",
        "invoice_created",
        "payment_received",
        "invoice_overdue",
        "installment_due",
        "webhook_received",
        "scheduled_timer",
        "appointment_booked",
        "appointment_updated",
        "appointment_cancelled",
        "appointment_days_before",
      ],
      item_note_type: ["important", "update", "general"],
      itinerary_category: [
        "dining",
        "activity",
        "transport",
        "accommodation",
        "other",
      ],
      payment_status: ["pending", "paid", "refunded", "failed"],
      pdf_target: [
        "itinerary_admin",
        "itinerary_client",
        "itinerary_vendor",
        "budget_report",
      ],
      todo_priority: ["low", "medium", "high", "urgent"],
      todo_status: ["open", "in_progress", "done", "cancelled"],
      trip_status: [
        "draft",
        "published",
        "editing",
        "complete",
        "inquiry",
        "booking",
        "booked",
        "cancelled",
        "lost",
      ],
    },
  },
} as const
