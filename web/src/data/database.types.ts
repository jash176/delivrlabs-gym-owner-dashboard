export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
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
      check_ins: {
        Row: {
          checked_in_at: string
          gym_id: string
          id: number
          member_id: string
          source: string
        }
        Insert: {
          checked_in_at?: string
          gym_id: string
          id?: never
          member_id: string
          source?: string
        }
        Update: {
          checked_in_at?: string
          gym_id?: string
          id?: never
          member_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "check_ins_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_ins_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_ins_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      event_bookings: {
        Row: {
          created_at: string
          event_id: string
          gym_id: string
          id: number
          member_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          gym_id: string
          id?: never
          member_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          gym_id?: string
          id?: never
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_bookings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_bookings_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_bookings_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_bookings_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          capacity: number
          created_at: string
          date: string
          description: string
          duration_mins: number
          gym_id: string
          host: string
          id: string
          kind: string
          location: string
          registered: number
          start_hour: number
          start_minute: number
          title: string
        }
        Insert: {
          capacity: number
          created_at?: string
          date: string
          description?: string
          duration_mins?: number
          gym_id: string
          host?: string
          id?: string
          kind: string
          location?: string
          registered?: number
          start_hour: number
          start_minute?: number
          title: string
        }
        Update: {
          capacity?: number
          created_at?: string
          date?: string
          description?: string
          duration_mins?: number
          gym_id?: string
          host?: string
          id?: string
          kind?: string
          location?: string
          registered?: number
          start_hour?: number
          start_minute?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
        ]
      }
      gym_staff: {
        Row: {
          created_at: string
          gym_id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          gym_id: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          gym_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gym_staff_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gym_staff_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
        ]
      }
      gyms: {
        Row: {
          accent_color: string
          contact: Json
          created_at: string
          currency: string
          display_font: string
          feature_overrides: Json
          gst_enabled: boolean
          id: string
          last_reward: Json | null
          locale: string
          logo_url: string | null
          member_seq: number
          mode: string
          monogram: string
          name: string
          plan: string
          primary_color: string
          radius: number
          receipt_prefix: string
          short_name: string
          slug: string
          status: string
          subscription_ends_on: string | null
          subscription_started_on: string | null
          tagline: string
          timezone: string
        }
        Insert: {
          accent_color?: string
          contact?: Json
          created_at?: string
          currency?: string
          display_font?: string
          feature_overrides?: Json
          gst_enabled?: boolean
          id?: string
          last_reward?: Json | null
          locale?: string
          logo_url?: string | null
          member_seq?: number
          mode?: string
          monogram: string
          name: string
          plan?: string
          primary_color?: string
          radius?: number
          receipt_prefix: string
          short_name: string
          slug: string
          status?: string
          subscription_ends_on?: string | null
          subscription_started_on?: string | null
          tagline?: string
          timezone?: string
        }
        Update: {
          accent_color?: string
          contact?: Json
          created_at?: string
          currency?: string
          display_font?: string
          feature_overrides?: Json
          gst_enabled?: boolean
          id?: string
          last_reward?: Json | null
          locale?: string
          logo_url?: string | null
          member_seq?: number
          mode?: string
          monogram?: string
          name?: string
          plan?: string
          primary_color?: string
          radius?: number
          receipt_prefix?: string
          short_name?: string
          slug?: string
          status?: string
          subscription_ends_on?: string | null
          subscription_started_on?: string | null
          tagline?: string
          timezone?: string
        }
        Relationships: []
      }
      inquiries: {
        Row: {
          channel: string | null
          created_at: string
          created_on: string
          duplicate_of: Json | null
          follow_up_on: string
          gym_id: string
          id: string
          interest: string
          name: string
          phone: string
          ref_code: string | null
          source: string
          status: string
          unread: boolean
          values: Json
          via: string
        }
        Insert: {
          channel?: string | null
          created_at?: string
          created_on: string
          duplicate_of?: Json | null
          follow_up_on: string
          gym_id: string
          id?: string
          interest?: string
          name: string
          phone: string
          ref_code?: string | null
          source: string
          status?: string
          unread?: boolean
          values?: Json
          via?: string
        }
        Update: {
          channel?: string | null
          created_at?: string
          created_on?: string
          duplicate_of?: Json | null
          follow_up_on?: string
          gym_id?: string
          id?: string
          interest?: string
          name?: string
          phone?: string
          ref_code?: string | null
          source?: string
          status?: string
          unread?: boolean
          values?: Json
          via?: string
        }
        Relationships: [
          {
            foreignKeyName: "inquiries_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inquiries_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_form_views: {
        Row: {
          channel: string
          count: number
          day: string
          gym_id: string
        }
        Insert: {
          channel?: string
          count?: number
          day: string
          gym_id: string
        }
        Update: {
          channel?: string
          count?: number
          day?: string
          gym_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_form_views_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_form_views_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_forms: {
        Row: {
          config: Json
          gym_id: string
          updated_at: string
        }
        Insert: {
          config: Json
          gym_id: string
          updated_at?: string
        }
        Update: {
          config?: Json
          gym_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_forms_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: true
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_forms_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: true
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_submissions_log: {
        Row: {
          at: string
          gym_id: string
          id: number
          ip: string
          phone_digits: string
        }
        Insert: {
          at?: string
          gym_id: string
          id?: never
          ip?: string
          phone_digits?: string
        }
        Update: {
          at?: string
          gym_id?: string
          id?: never
          ip?: string
          phone_digits?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_submissions_log_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_submissions_log_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
        ]
      }
      member_balances: {
        Row: {
          carried: number
          gym_id: string
          member_id: string
        }
        Insert: {
          carried: number
          gym_id: string
          member_id: string
        }
        Update: {
          carried?: number
          gym_id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_balances_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_balances_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_balances_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      member_credits: {
        Row: {
          gym_id: string
          id: string
          kind: string
          label: string
          member_id: string
          referral_id: string | null
          used_on_receipt: string | null
          value: number
        }
        Insert: {
          gym_id: string
          id?: string
          kind: string
          label: string
          member_id: string
          referral_id?: string | null
          used_on_receipt?: string | null
          value: number
        }
        Update: {
          gym_id?: string
          id?: string
          kind?: string
          label?: string
          member_id?: string
          referral_id?: string | null
          used_on_receipt?: string | null
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "member_credits_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_credits_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_credits_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_credits_member_same_gym"
            columns: ["gym_id", "member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["gym_id", "id"]
          },
          {
            foreignKeyName: "member_credits_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "referrals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_credits_used_on_receipt_fkey"
            columns: ["used_on_receipt"]
            isOneToOne: false
            referencedRelation: "receipts"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          birthday: string
          code: string
          created_at: string
          end_on: string
          first_name: string
          gender: string
          gym_id: string
          id: string
          joined_on: string
          last_name: string
          paid_amount: number
          phone: string
          plan_id: string
          price: number
          referral_code: string
          start_on: string
          weekly_frequency: number
        }
        Insert: {
          birthday: string
          code: string
          created_at?: string
          end_on: string
          first_name: string
          gender: string
          gym_id: string
          id?: string
          joined_on: string
          last_name?: string
          paid_amount?: number
          phone: string
          plan_id: string
          price: number
          referral_code: string
          start_on: string
          weekly_frequency?: number
        }
        Update: {
          birthday?: string
          code?: string
          created_at?: string
          end_on?: string
          first_name?: string
          gender?: string
          gym_id?: string
          id?: string
          joined_on?: string
          last_name?: string
          paid_amount?: number
          phone?: string
          plan_id?: string
          price?: number
          referral_code?: string
          start_on?: string
          weekly_frequency?: number
        }
        Relationships: [
          {
            foreignKeyName: "members_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_gym_id_plan_id_fkey"
            columns: ["gym_id", "plan_id"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["gym_id", "id"]
          },
        ]
      }
      membership_plans: {
        Row: {
          active: boolean
          code: string
          gym_id: string
          id: string
          months: number
          name: string
          price: number
          sort: number
        }
        Insert: {
          active?: boolean
          code: string
          gym_id: string
          id?: string
          months: number
          name: string
          price: number
          sort?: number
        }
        Update: {
          active?: boolean
          code?: string
          gym_id?: string
          id?: string
          months?: number
          name?: string
          price?: number
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "membership_plans_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_plans_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_sends: {
        Row: {
          gym_id: string
          id: number
          offer_id: string
          sent_on: string
          target_id: string
          target_kind: string
        }
        Insert: {
          gym_id: string
          id?: never
          offer_id: string
          sent_on: string
          target_id: string
          target_kind: string
        }
        Update: {
          gym_id?: string
          id?: never
          offer_id?: string
          sent_on?: string
          target_id?: string
          target_kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_sends_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_sends_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offer_sends_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
        ]
      }
      offers: {
        Row: {
          code: string
          created_on: string
          for_new: boolean
          for_renewals: boolean
          gym_id: string
          id: string
          max_redemptions: number | null
          message: string
          plans: string[]
          seq: number
          title: string
          type: string
          valid_from: string
          valid_to: string
          value: number
        }
        Insert: {
          code: string
          created_on: string
          for_new?: boolean
          for_renewals?: boolean
          gym_id: string
          id?: string
          max_redemptions?: number | null
          message?: string
          plans?: string[]
          seq?: never
          title: string
          type: string
          valid_from: string
          valid_to: string
          value: number
        }
        Update: {
          code?: string
          created_on?: string
          for_new?: boolean
          for_renewals?: boolean
          gym_id?: string
          id?: string
          max_redemptions?: number | null
          message?: string
          plans?: string[]
          seq?: never
          title?: string
          type?: string
          valid_from?: string
          valid_to?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "offers_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_snapshots: {
        Row: {
          before: Json
          carried_before: number
          credit_ids: string[]
          gym_id: string
          member_id: string
          receipt_id: string
        }
        Insert: {
          before: Json
          carried_before?: number
          credit_ids?: string[]
          gym_id: string
          member_id: string
          receipt_id: string
        }
        Update: {
          before?: Json
          carried_before?: number
          credit_ids?: string[]
          gym_id?: string
          member_id?: string
          receipt_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_snapshots_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_snapshots_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_snapshots_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_snapshots_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: true
            referencedRelation: "receipts"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          gym_id: string
          id: string
          member_id: string
          method: string
          paid_on: string
          plan_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          gym_id: string
          id?: string
          member_id: string
          method: string
          paid_on: string
          plan_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          gym_id?: string
          id?: string
          member_id?: string
          method?: string
          paid_on?: string
          plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          active: boolean
          category: string
          cost: number | null
          created_on: string
          gym_id: string
          id: string
          low_at: number
          name: string
          price: number
          seq: number
          unit: string
        }
        Insert: {
          active?: boolean
          category: string
          cost?: number | null
          created_on: string
          gym_id: string
          id?: string
          low_at?: number
          name: string
          price: number
          seq?: never
          unit?: string
        }
        Update: {
          active?: boolean
          category?: string
          cost?: number | null
          created_on?: string
          gym_id?: string
          id?: string
          low_at?: number
          name?: string
          price?: number
          seq?: never
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string
          phone: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email?: string
          full_name?: string
          phone?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          phone?: string
          user_id?: string
        }
        Relationships: []
      }
      receipt_counters: {
        Row: {
          financial_year: string
          gym_id: string
          last_number: number
        }
        Insert: {
          financial_year: string
          gym_id: string
          last_number?: number
        }
        Update: {
          financial_year?: string
          gym_id?: string
          last_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "receipt_counters_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipt_counters_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
        ]
      }
      receipts: {
        Row: {
          balance_after: number | null
          created_at: string
          customer_name: string
          customer_phone: string
          gym_id: string
          id: string
          imported: boolean
          issued_at: string | null
          issued_on: string
          kind: string
          lines: Json
          member_id: string | null
          method: string
          note: string
          number: string
          offer_id: string | null
          on_account: boolean
          paid: number
          payment_id: string | null
          public_token: string
          purpose: string
          received_by: string
          sale_id: string | null
          seq: number
          tax_lines: Json
          total: number
          voided: boolean
        }
        Insert: {
          balance_after?: number | null
          created_at?: string
          customer_name: string
          customer_phone?: string
          gym_id: string
          id?: string
          imported?: boolean
          issued_at?: string | null
          issued_on: string
          kind: string
          lines?: Json
          member_id?: string | null
          method: string
          note?: string
          number: string
          offer_id?: string | null
          on_account?: boolean
          paid: number
          payment_id?: string | null
          public_token?: string
          purpose: string
          received_by?: string
          sale_id?: string | null
          seq?: never
          tax_lines?: Json
          total: number
          voided?: boolean
        }
        Update: {
          balance_after?: number | null
          created_at?: string
          customer_name?: string
          customer_phone?: string
          gym_id?: string
          id?: string
          imported?: boolean
          issued_at?: string | null
          issued_on?: string
          kind?: string
          lines?: Json
          member_id?: string | null
          method?: string
          note?: string
          number?: string
          offer_id?: string | null
          on_account?: boolean
          paid?: number
          payment_id?: string | null
          public_token?: string
          purpose?: string
          received_by?: string
          sale_id?: string | null
          seq?: never
          tax_lines?: Json
          total?: number
          voided?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "receipts_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          created_on: string
          gym_id: string
          id: string
          inquiry_id: string | null
          member_id: string | null
          referred_name: string
          referred_phone: string
          referrer_id: string
          reward: Json | null
          seq: number
          status: string
          via: string
        }
        Insert: {
          created_on: string
          gym_id: string
          id?: string
          inquiry_id?: string | null
          member_id?: string | null
          referred_name: string
          referred_phone?: string
          referrer_id: string
          reward?: Json | null
          seq?: never
          status?: string
          via: string
        }
        Update: {
          created_on?: string
          gym_id?: string
          id?: string
          inquiry_id?: string | null
          member_id?: string | null
          referred_name?: string
          referred_phone?: string
          referrer_id?: string
          reward?: Json | null
          seq?: never
          status?: string
          via?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_inquiry_id_fkey"
            columns: ["inquiry_id"]
            isOneToOne: false
            referencedRelation: "inquiries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_same_gym"
            columns: ["gym_id", "referrer_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["gym_id", "id"]
          },
        ]
      }
      reminders_log: {
        Row: {
          channel: string
          created_at: string
          gym_id: string
          id: string
          kind: string
          member_id: string
          sent_by: string | null
          sent_on: string
        }
        Insert: {
          channel?: string
          created_at?: string
          gym_id: string
          id?: string
          kind: string
          member_id: string
          sent_by?: string | null
          sent_on: string
        }
        Update: {
          channel?: string
          created_at?: string
          gym_id?: string
          id?: string
          kind?: string
          member_id?: string
          sent_by?: string | null
          sent_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_log_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_log_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_log_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          at: string | null
          customer_name: string
          customer_phone: string
          discount: number
          gym_id: string
          id: string
          lines: Json
          member_id: string | null
          method: string
          on: string
          on_account: boolean
          receipt_id: string | null
          seq: number
          total: number
        }
        Insert: {
          at?: string | null
          customer_name: string
          customer_phone?: string
          discount?: number
          gym_id: string
          id?: string
          lines: Json
          member_id?: string | null
          method: string
          on: string
          on_account?: boolean
          receipt_id?: string | null
          seq?: never
          total: number
        }
        Update: {
          at?: string | null
          customer_name?: string
          customer_phone?: string
          discount?: number
          gym_id?: string
          id?: string
          lines?: Json
          member_id?: string | null
          method?: string
          on?: string
          on_account?: boolean
          receipt_id?: string | null
          seq?: never
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_moves: {
        Row: {
          gym_id: string
          id: string
          kind: string
          on: string
          product_id: string
          qty: number
          reason: string | null
          sale_id: string | null
          seq: number
          supplier: string | null
          unit_cost: number | null
        }
        Insert: {
          gym_id: string
          id?: string
          kind: string
          on: string
          product_id: string
          qty: number
          reason?: string | null
          sale_id?: string | null
          seq?: never
          supplier?: string | null
          unit_cost?: number | null
        }
        Update: {
          gym_id?: string
          id?: string
          kind?: string
          on?: string
          product_id?: string
          qty?: number
          reason?: string | null
          sale_id?: string | null
          seq?: never
          supplier?: string | null
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_moves_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gym_public_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_moves_gym_id_fkey"
            columns: ["gym_id"]
            isOneToOne: false
            referencedRelation: "gyms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_moves_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_moves_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      gym_public_config: {
        Row: {
          accent_color: string | null
          contact: Json | null
          currency: string | null
          display_font: string | null
          feature_overrides: Json | null
          id: string | null
          locale: string | null
          logo_url: string | null
          mode: string | null
          monogram: string | null
          name: string | null
          plan: string | null
          primary_color: string | null
          radius: number | null
          short_name: string | null
          slug: string | null
          status: string | null
          tagline: string | null
          timezone: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      active_gym_id: { Args: { p_slug: string }; Returns: string }
      adjust_stock: {
        Args: { p_product_id: string; p_qty: number; p_reason?: string }
        Returns: undefined
      }
      apply_payment: { Args: { p: Json }; Returns: Json }
      apply_sale: { Args: { p: Json; p_gym_id: string }; Returns: string }
      assert_can_read: { Args: { p_gym_id: string }; Returns: undefined }
      assert_platform_admin: { Args: never; Returns: undefined }
      assert_staff: {
        Args: { p_gym_id: string; p_owner_only?: boolean }
        Returns: undefined
      }
      attendance_window: {
        Args: { p_gym_id: string; p_since: string }
        Returns: Json
      }
      auth_user_id_by_email: { Args: { p_email: string }; Returns: string }
      check_in: { Args: { p_member_id: string }; Returns: Json }
      create_event: { Args: { p: Json; p_gym_id: string }; Returns: string }
      create_inquiry: { Args: { p: Json; p_gym_id: string }; Returns: string }
      delete_unclaimed_user: { Args: { p_user_id: string }; Returns: boolean }
      financial_year: { Args: { p_on: string }; Returns: string }
      get_lead_form: { Args: { p_slug: string }; Returns: Json }
      get_public_receipt: { Args: { p_token: string }; Returns: Json }
      gym_now_hhmi: { Args: { p_gym_id: string }; Returns: string }
      gym_today: { Args: { p_gym_id: string }; Returns: string }
      is_gym_staff: { Args: { p_gym_id: string }; Returns: boolean }
      is_platform_admin: { Args: never; Returns: boolean }
      log_reminder: {
        Args: { p_channel?: string; p_kind: string; p_member_id: string }
        Returns: undefined
      }
      mark_inquiry_read: { Args: { p_id: string }; Returns: undefined }
      mark_offer_sent: {
        Args: { p_kind: string; p_offer_id: string; p_target_id: string }
        Returns: undefined
      }
      member_status: {
        Args: { p_end_on: string; p_today: string }
        Returns: string
      }
      next_receipt_number: {
        Args: { p_gym_id: string; p_issued_on: string }
        Returns: string
      }
      phone_digits: { Args: { p: string }; Returns: string }
      platform_create_gym: { Args: { p: Json }; Returns: string }
      platform_extend_subscription: {
        Args: { p_gym_id: string; p_months?: number }
        Returns: string
      }
      platform_gym_list: {
        Args: never
        Returns: {
          active_members: number
          created_at: string
          id: string
          member_count: number
          monogram: string
          name: string
          owner_email: string
          owner_name: string
          plan: string
          primary_color: string
          short_name: string
          slug: string
          staff_count: number
          status: string
          subscription_ends_on: string
          subscription_started_on: string
        }[]
      }
      platform_gym_staff: {
        Args: { p_gym_id: string }
        Returns: {
          confirmed: boolean
          email: string
          full_name: string
          invited_at: string
          last_sign_in_at: string
          role: string
          user_id: string
        }[]
      }
      platform_set_gym_status: {
        Args: { p_gym_id: string; p_status: string }
        Returns: undefined
      }
      platform_update_gym: {
        Args: { p: Json; p_gym_id: string }
        Returns: undefined
      }
      record_lead_view: {
        Args: { p_channel?: string; p_slug: string }
        Returns: undefined
      }
      referral_on_join: {
        Args: {
          p_from_inquiry: string
          p_gym_id: string
          p_member_id: string
          p_name: string
          p_phone: string
          p_referrer_id: string
        }
        Returns: undefined
      }
      resolve_referral_code: {
        Args: { p_code: string; p_slug: string }
        Returns: string
      }
      restock: {
        Args: {
          p_product_id: string
          p_qty: number
          p_supplier?: string
          p_unit_cost?: number
        }
        Returns: undefined
      }
      reward_referral: {
        Args: { p_choice: Json; p_note?: string; p_referral_id: string }
        Returns: undefined
      }
      save_offer: { Args: { p: Json; p_gym_id: string }; Returns: string }
      save_product: { Args: { p: Json; p_gym_id: string }; Returns: string }
      set_carried: {
        Args: { p_amount: number; p_gym_id: string; p_member_id: string }
        Returns: undefined
      }
      set_inquiry_status: {
        Args: { p_id: string; p_status: string }
        Returns: undefined
      }
      slug_available: { Args: { p_slug: string }; Returns: boolean }
      staff_name: { Args: never; Returns: string }
      staff_role: { Args: { p_gym_id: string }; Returns: string }
      stock_of: { Args: { p_product_id: string }; Returns: number }
      submit_lead: { Args: { p: Json; p_slug: string }; Returns: string }
      void_payment: { Args: { p_receipt_id: string }; Returns: undefined }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
    Enums: {},
  },
} as const

