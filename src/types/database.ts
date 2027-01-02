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
      accessories: {
        Row: {
          barcode: string | null
          compatible_model: string | null
          connector_in: string | null
          connector_out: string | null
          cost_price: number
          created_at: string
          description: string | null
          id: string
          is_featured: boolean
          is_visible: boolean
          min_stock: number
          name: string
          old_price: number | null
          photo_urls: string[] | null
          ports_count: number | null
          power_watts: number | null
          price: number
          promo_badge: string | null
          purchase_ordered_at: string | null
          screen_size: string | null
          sku: string | null
          source: Database["public"]["Enums"]["device_source"] | null
          status: string
          stock: number
          supplier_id: string | null
          supplier_sku: string | null
          type: string
          updated_at: string
          warehouse_location: string | null
          warranty_months: number
        }
        Insert: {
          barcode?: string | null
          compatible_model?: string | null
          connector_in?: string | null
          connector_out?: string | null
          cost_price?: number
          created_at?: string
          description?: string | null
          id?: string
          is_featured?: boolean
          is_visible?: boolean
          min_stock?: number
          name: string
          old_price?: number | null
          photo_urls?: string[] | null
          ports_count?: number | null
          power_watts?: number | null
          price?: number
          promo_badge?: string | null
          purchase_ordered_at?: string | null
          screen_size?: string | null
          sku?: string | null
          source?: Database["public"]["Enums"]["device_source"] | null
          status?: string
          stock?: number
          supplier_id?: string | null
          supplier_sku?: string | null
          type: string
          updated_at?: string
          warehouse_location?: string | null
          warranty_months?: number
        }
        Update: {
          barcode?: string | null
          compatible_model?: string | null
          connector_in?: string | null
          connector_out?: string | null
          cost_price?: number
          created_at?: string
          description?: string | null
          id?: string
          is_featured?: boolean
          is_visible?: boolean
          min_stock?: number
          name?: string
          old_price?: number | null
          photo_urls?: string[] | null
          ports_count?: number | null
          power_watts?: number | null
          price?: number
          promo_badge?: string | null
          purchase_ordered_at?: string | null
          screen_size?: string | null
          sku?: string | null
          source?: Database["public"]["Enums"]["device_source"] | null
          status?: string
          stock?: number
          supplier_id?: string | null
          supplier_sku?: string | null
          type?: string
          updated_at?: string
          warehouse_location?: string | null
          warranty_months?: number
        }
        Relationships: [
          {
            foreignKeyName: "accessories_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_entity_insights: {
        Row: {
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          insights: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          insights: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          insights?: Json
          updated_at?: string
        }
        Relationships: []
      }
      cash_registers: {
        Row: {
          balance: number
          created_at: string
          id: string
          name: string
          type: string
          updated_at: string
        }
        Insert: {
          balance?: number
          created_at?: string
          id?: string
          name: string
          type: string
          updated_at?: string
        }
        Update: {
          balance?: number
          created_at?: string
          id?: string
          name?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          ai_profile: Json | null
          created_at: string
          device_name: string | null
          discount_percent: number
          email: string | null
          id: string
          last_visit: string | null
          name: string
          notes: string | null
          notes_about_preferences: string | null
          orders_completed: number | null
          orders_total: number | null
          phone: string
          photo_urls: string[] | null
          preferred_contact: string | null
          social_links: Json | null
          source: string | null
          tags: string[] | null
          telegram_id: string | null
          total_spent: number
          total_visits: number
          updated_at: string
          vip_status: string | null
        }
        Insert: {
          ai_profile?: Json | null
          created_at?: string
          device_name?: string | null
          discount_percent?: number
          email?: string | null
          id?: string
          last_visit?: string | null
          name: string
          notes?: string | null
          notes_about_preferences?: string | null
          orders_completed?: number | null
          orders_total?: number | null
          phone: string
          photo_urls?: string[] | null
          preferred_contact?: string | null
          social_links?: Json | null
          source?: string | null
          tags?: string[] | null
          telegram_id?: string | null
          total_spent?: number
          total_visits?: number
          updated_at?: string
          vip_status?: string | null
        }
        Update: {
          ai_profile?: Json | null
          created_at?: string
          device_name?: string | null
          discount_percent?: number
          email?: string | null
          id?: string
          last_visit?: string | null
          name?: string
          notes?: string | null
          notes_about_preferences?: string | null
          orders_completed?: number | null
          orders_total?: number | null
          phone?: string
          photo_urls?: string[] | null
          preferred_contact?: string | null
          social_links?: Json | null
          source?: string | null
          tags?: string[] | null
          telegram_id?: string | null
          total_spent?: number
          total_visits?: number
          updated_at?: string
          vip_status?: string | null
        }
        Relationships: []
      }
      devices: {
        Row: {
          accessories_included: string | null
          battery_health: number | null
          brand: string | null
          care_installation_id: string | null
          charging_port: string | null
          color: string | null
          condition_description: string | null
          trade_in_enabled: boolean
          public_condition: Json | null
          condition_grade:
            | Database["public"]["Enums"]["device_condition"]
            | null
          cost_price: number
          cpu: string | null
          created_at: string
          description: string | null
          gpu: string | null
          id: string
          imei: string | null
          is_featured: boolean
          is_visible: boolean
          max_charging_watts: number | null
          model: string | null
          needs_repair: boolean
          notes: string | null
          old_price: number | null
          original_box: boolean | null
          photo_urls: string[] | null
          price: number
          promo_badge: string | null
          purchase_id: string | null
          purchased_from: string | null
          ram: string | null
          repair_cost: number
          repair_node: string | null
          repair_np_ttn: string | null
          repair_parts_replaced: Json
          repair_status: string
          screen_size: string | null
          serial_number: string | null
          sku: string | null
          source: Database["public"]["Enums"]["device_source"] | null
          source_reference: string | null
          status: string
          storage: string | null
          supplier_id: string | null
          type: string
          updated_at: string
          warehouse_location: string | null
          warranty_months: number
        }
        Insert: {
          accessories_included?: string | null
          battery_health?: number | null
          brand?: string | null
          care_installation_id?: string | null
          charging_port?: string | null
          color?: string | null
          condition_description?: string | null
          trade_in_enabled?: boolean
          public_condition?: Json | null
          condition_grade?:
            | Database["public"]["Enums"]["device_condition"]
            | null
          cost_price?: number
          cpu?: string | null
          created_at?: string
          description?: string | null
          gpu?: string | null
          id?: string
          imei?: string | null
          is_featured?: boolean
          is_visible?: boolean
          max_charging_watts?: number | null
          model?: string | null
          needs_repair?: boolean
          notes?: string | null
          old_price?: number | null
          original_box?: boolean | null
          photo_urls?: string[] | null
          price?: number
          promo_badge?: string | null
          purchase_id?: string | null
          purchased_from?: string | null
          ram?: string | null
          repair_cost?: number
          repair_node?: string | null
          repair_np_ttn?: string | null
          repair_parts_replaced?: Json
          repair_status?: string
          screen_size?: string | null
          serial_number?: string | null
          sku?: string | null
          source?: Database["public"]["Enums"]["device_source"] | null
          source_reference?: string | null
          status?: string
          storage?: string | null
          supplier_id?: string | null
          type: string
          updated_at?: string
          warehouse_location?: string | null
          warranty_months?: number
        }
        Update: {
          accessories_included?: string | null
          battery_health?: number | null
          brand?: string | null
          care_installation_id?: string | null
          charging_port?: string | null
          color?: string | null
          condition_description?: string | null
          trade_in_enabled?: boolean
          public_condition?: Json | null
          condition_grade?:
            | Database["public"]["Enums"]["device_condition"]
            | null
          cost_price?: number
          cpu?: string | null
          created_at?: string
          description?: string | null
          gpu?: string | null
          id?: string
          imei?: string | null
          is_featured?: boolean
          is_visible?: boolean
          max_charging_watts?: number | null
          model?: string | null
          needs_repair?: boolean
          notes?: string | null
          old_price?: number | null
          original_box?: boolean | null
          photo_urls?: string[] | null
          price?: number
          promo_badge?: string | null
          purchase_id?: string | null
          purchased_from?: string | null
          ram?: string | null
          repair_cost?: number
          repair_node?: string | null
          repair_np_ttn?: string | null
          repair_parts_replaced?: Json
          repair_status?: string
          screen_size?: string | null
          serial_number?: string | null
          sku?: string | null
          source?: Database["public"]["Enums"]["device_source"] | null
          source_reference?: string | null
          status?: string
          storage?: string | null
          supplier_id?: string | null
          type?: string
          updated_at?: string
          warehouse_location?: string | null
          warranty_months?: number
        }
        Relationships: [
          {
            foreignKeyName: "devices_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_categories: {
        Row: {
          description: string | null
          id: string
          name: string
          safe_type: string
        }
        Insert: {
          description?: string | null
          id?: string
          name: string
          safe_type: string
        }
        Update: {
          description?: string | null
          id?: string
          name?: string
          safe_type?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          category_id: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          paid_at: string
          paid_from_register_id: string | null
          paid_from_safe_id: string | null
          receipt_url: string | null
        }
        Insert: {
          amount: number
          category_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          paid_at?: string
          paid_from_register_id?: string | null
          paid_from_safe_id?: string | null
          receipt_url?: string | null
        }
        Update: {
          amount?: number
          category_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          paid_at?: string
          paid_from_register_id?: string | null
          paid_from_safe_id?: string | null
          receipt_url?: string | null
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
            foreignKeyName: "expenses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_paid_from_safe_id_fkey"
            columns: ["paid_from_safe_id"]
            isOneToOne: false
            referencedRelation: "safes"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          item_id: string
          item_type: string
          quantity_change: number
          reason: string
          reference_id: string | null
          unit_cost: number | null
          note: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          item_id: string
          item_type: string
          quantity_change: number
          reason: string
          reference_id?: string | null
          unit_cost?: number | null
          note?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          item_id?: string
          item_type?: string
          quantity_change?: number
          reason?: string
          reference_id?: string | null
          unit_cost?: number | null
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      partners: {
        Row: {
          balance: number
          created_at: string
          discount_percent: number
          id: string
          name: string
          phone: string
          promo_code: string
          reward_percent: number
          status: string
          updated_at: string
        }
        Insert: {
          balance?: number
          created_at?: string
          discount_percent?: number
          id?: string
          name: string
          phone: string
          promo_code: string
          reward_percent?: number
          status?: string
          updated_at?: string
        }
        Update: {
          balance?: number
          created_at?: string
          discount_percent?: number
          id?: string
          name?: string
          phone?: string
          promo_code?: string
          reward_percent?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      parts: {
        Row: {
          compatible_with: string | null
          cost_price: number
          created_at: string
          debt_amount: number
          id: string
          min_stock: number
          name: string
          np_ttn: string | null
          origin_type: string | null
          paid_at: string | null
          paid_from_safe_id: string | null
          part_number: string | null
          payment_due_date: string | null
          payment_status: string
          price: number | null
          purchase_id: string | null
          status: string
          stock: number
          supplier_id: string | null
          type: string
          updated_at: string
        }
        Insert: {
          compatible_with?: string | null
          cost_price?: number
          created_at?: string
          debt_amount?: number
          id?: string
          min_stock?: number
          name: string
          np_ttn?: string | null
          origin_type?: string | null
          paid_at?: string | null
          paid_from_safe_id?: string | null
          part_number?: string | null
          payment_due_date?: string | null
          payment_status?: string
          price?: number | null
          purchase_id?: string | null
          status?: string
          stock?: number
          supplier_id?: string | null
          type: string
          updated_at?: string
        }
        Update: {
          compatible_with?: string | null
          cost_price?: number
          created_at?: string
          debt_amount?: number
          id?: string
          min_stock?: number
          name?: string
          np_ttn?: string | null
          origin_type?: string | null
          paid_at?: string | null
          paid_from_safe_id?: string | null
          part_number?: string | null
          payment_due_date?: string | null
          payment_status?: string
          price?: number | null
          purchase_id?: string | null
          status?: string
          stock?: number
          supplier_id?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "parts_paid_from_safe_id_fkey"
            columns: ["paid_from_safe_id"]
            isOneToOne: false
            referencedRelation: "safes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_splits: {
        Row: {
          amount: number
          cash_register_id: string
          cashless_channel: string | null
          fee_amount: number
          id: string
          method: string
          monobank_payment_id: string | null
          sale_id: string
        }
        Insert: {
          amount: number
          cash_register_id: string
          cashless_channel?: string | null
          fee_amount?: number
          id?: string
          method: string
          monobank_payment_id?: string | null
          sale_id: string
        }
        Update: {
          amount?: number
          cash_register_id?: string
          cashless_channel?: string | null
          fee_amount?: number
          id?: string
          method?: string
          monobank_payment_id?: string | null
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_splits_cash_register_id_fkey"
            columns: ["cash_register_id"]
            isOneToOne: false
            referencedRelation: "cash_registers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_splits_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          role: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          role?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          role?: string
        }
        Relationships: []
      }
      purchase_items: {
        Row: {
          id: string
          item_id: string | null
          item_type: string
          purchase_id: string
          quantity: number
          total_price: number
          unit_price: number
        }
        Insert: {
          id?: string
          item_id?: string | null
          item_type: string
          purchase_id: string
          quantity?: number
          total_price: number
          unit_price: number
        }
        Update: {
          id?: string
          item_id?: string | null
          item_type?: string
          purchase_id?: string
          quantity?: number
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_items_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      purchases: {
        Row: {
          created_at: string
          created_by: string
          expected_delivery: string | null
          id: string
          notes: string | null
          order_number: string | null
          paid_at: string | null
          paid_from_safe_id: string | null
          payment_terms: string | null
          payment_type: string
          received_at: string | null
          status: string
          supplier_id: string | null
          total_amount: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          expected_delivery?: string | null
          id?: string
          notes?: string | null
          order_number?: string | null
          paid_at?: string | null
          paid_from_safe_id?: string | null
          payment_terms?: string | null
          payment_type?: string
          received_at?: string | null
          status?: string
          supplier_id?: string | null
          total_amount?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expected_delivery?: string | null
          id?: string
          notes?: string | null
          order_number?: string | null
          paid_at?: string | null
          paid_from_safe_id?: string | null
          payment_terms?: string | null
          payment_type?: string
          received_at?: string | null
          status?: string
          supplier_id?: string | null
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchases_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_paid_from_safe_id_fkey"
            columns: ["paid_from_safe_id"]
            isOneToOne: false
            referencedRelation: "safes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      repair_parts: {
        Row: {
          id: string
          part_id: string
          quantity: number
          repair_id: string
          unit_cost: number
          unit_price: number
        }
        Insert: {
          id?: string
          part_id: string
          quantity?: number
          repair_id: string
          unit_cost?: number
          unit_price?: number
        }
        Update: {
          id?: string
          part_id?: string
          quantity?: number
          repair_id?: string
          unit_cost?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "repair_parts_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_parts_repair_id_fkey"
            columns: ["repair_id"]
            isOneToOne: false
            referencedRelation: "repairs"
            referencedColumns: ["id"]
          },
        ]
      }
      repair_services: {
        Row: {
          created_at: string
          id: string
          name: string
          price: number
          cost: number
          quantity: number
          repair_id: string
          service_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          price?: number
          cost?: number
          quantity?: number
          repair_id: string
          service_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          price?: number
          cost?: number
          quantity?: number
          repair_id?: string
          service_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "repair_services_repair_id_fkey"
            columns: ["repair_id"]
            isOneToOne: false
            referencedRelation: "repairs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      repair_status_log: {
        Row: {
          changed_by: string | null
          created_at: string
          from_status: string | null
          id: string
          is_customer_visible: boolean | null
          notes: string | null
          repair_id: string
          to_status: string
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          is_customer_visible?: boolean | null
          notes?: string | null
          repair_id: string
          to_status: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          is_customer_visible?: boolean | null
          notes?: string | null
          repair_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "repair_status_log_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_status_log_repair_id_fkey"
            columns: ["repair_id"]
            isOneToOne: false
            referencedRelation: "repairs"
            referencedColumns: ["id"]
          },
        ]
      }
      repair_followups: {
        Row: {
          repair_id: string
          revision: number
          next_contact_at: string | null
          waiting_part: string | null
          approval_channel: "phone" | "messenger" | null
          approved_price: number | null
          approved_at: string | null
          received_at: string | null
          updated_by: string
          updated_at: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      repairs: {
        Row: {
          site_booking?: Json | null
          ai_diagnostic: Json | null
          assigned_to: string | null
          care_installation_id: string | null
          completed_at: string | null
          cost: number
          created_at: string
          customer_communication_log: Json | null
          customer_id: string | null
          device_accessories_included: string | null
          device_condition:
            | Database["public"]["Enums"]["device_condition"]
            | null
          device_condition_description: string | null
          device_condition_photos: string[] | null
          device_imei: string | null
          device_name: string
          device_password: string | null
          diagnosis_result: string | null
          estimated_completion: string | null
          external_sc_cost: number
          id: string
          inventory_device_id: string | null
          is_external_sc: boolean
          is_warranty: boolean | null
          issue: string
          issue_diagnostics: string[] | null
          issue_nodes: string[] | null
          markup_amount: number
          notes: string | null
          np_ttn: string | null
          partner_id: string | null
          paid_at: string | null
          payment_status: Database["public"]["Enums"]["payment_status"] | null
          photo_urls: string[] | null
          price: number
          promo_code_used: string | null
          client_order_id: string | null
          passport_request_id: string | null
          source: Database["public"]["Enums"]["repair_source"] | null
          status: string
          technician_notes_internal: string | null
          tracking_token: string | null
          public_token: string
          updated_at: string
          warranty_for_repair_id: string | null
          warranty_months: number
        }
        Insert: {
          site_booking?: Json | null
          ai_diagnostic?: Json | null
          assigned_to?: string | null
          care_installation_id?: string | null
          completed_at?: string | null
          cost?: number
          created_at?: string
          customer_communication_log?: Json | null
          customer_id?: string | null
          device_accessories_included?: string | null
          device_condition?:
            | Database["public"]["Enums"]["device_condition"]
            | null
          device_condition_description?: string | null
          device_condition_photos?: string[] | null
          device_imei?: string | null
          device_name: string
          device_password?: string | null
          diagnosis_result?: string | null
          estimated_completion?: string | null
          external_sc_cost?: number
          id?: string
          inventory_device_id?: string | null
          is_external_sc?: boolean
          is_warranty?: boolean | null
          issue: string
          issue_diagnostics?: string[] | null
          issue_nodes?: string[] | null
          markup_amount?: number
          notes?: string | null
          np_ttn?: string | null
          partner_id?: string | null
          paid_at?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"] | null
          photo_urls?: string[] | null
          price?: number
          promo_code_used?: string | null
          client_order_id?: string | null
          passport_request_id?: string | null
          source?: Database["public"]["Enums"]["repair_source"] | null
          status?: string
          technician_notes_internal?: string | null
          tracking_token?: string | null
          public_token?: string
          updated_at?: string
          warranty_for_repair_id?: string | null
          warranty_months?: number
        }
        Update: {
          site_booking?: Json | null
          ai_diagnostic?: Json | null
          assigned_to?: string | null
          care_installation_id?: string | null
          completed_at?: string | null
          cost?: number
          created_at?: string
          customer_communication_log?: Json | null
          customer_id?: string | null
          device_accessories_included?: string | null
          device_condition?:
            | Database["public"]["Enums"]["device_condition"]
            | null
          device_condition_description?: string | null
          device_condition_photos?: string[] | null
          device_imei?: string | null
          device_name?: string
          device_password?: string | null
          diagnosis_result?: string | null
          estimated_completion?: string | null
          external_sc_cost?: number
          id?: string
          inventory_device_id?: string | null
          is_external_sc?: boolean
          is_warranty?: boolean | null
          issue?: string
          issue_diagnostics?: string[] | null
          issue_nodes?: string[] | null
          markup_amount?: number
          notes?: string | null
          np_ttn?: string | null
          partner_id?: string | null
          paid_at?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"] | null
          photo_urls?: string[] | null
          price?: number
          promo_code_used?: string | null
          client_order_id?: string | null
          passport_request_id?: string | null
          source?: Database["public"]["Enums"]["repair_source"] | null
          status?: string
          technician_notes_internal?: string | null
          tracking_token?: string | null
          public_token?: string
          updated_at?: string
          warranty_for_repair_id?: string | null
          warranty_months?: number
        }
        Relationships: [
          {
            foreignKeyName: "repairs_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repairs_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repairs_inventory_device_id_fkey"
            columns: ["inventory_device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repairs_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repairs_warranty_for_repair_id_fkey"
            columns: ["warranty_for_repair_id"]
            isOneToOne: false
            referencedRelation: "repairs"
            referencedColumns: ["id"]
          },
        ]
      }
      safes: {
        Row: {
          balance: number
          balance_cash: number | null
          balance_cashless: number | null
          created_at: string
          id: string
          name: string
          type: string
          updated_at: string
        }
        Insert: {
          balance?: number
          balance_cash?: number | null
          balance_cashless?: number | null
          created_at?: string
          id?: string
          name: string
          type: string
          updated_at?: string
        }
        Update: {
          balance?: number
          balance_cash?: number | null
          balance_cashless?: number | null
          created_at?: string
          id?: string
          name?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      sale_items: {
        Row: {
          id: string
          item_id: string
          item_type: string
          quantity: number
          sale_id: string
          total_price: number
          unit_cost: number | null
          unit_price: number
        }
        Insert: {
          id?: string
          item_id: string
          item_type: string
          quantity?: number
          sale_id: string
          total_price: number
          unit_cost?: number | null
          unit_price: number
        }
        Update: {
          id?: string
          item_id?: string
          item_type?: string
          quantity?: number
          sale_id?: string
          total_price?: number
          unit_cost?: number | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          shop_local_fee: number | null
          shop_care_paid: Json | null
          shop_care_issued_on: string | null
          shop_care_issued_by: string | null
          created_at: string
          created_by: string
          customer_id: string | null
          delivery_address: string | null
          delivery_needed: boolean | null
          delivery_tracking: string | null
          discount: number
          id: string
          is_warranty: boolean | null
          monobank_payment_id: string | null
          notes: string | null
          partner_id: string | null
          promo_code_used: string | null
          return_reason: string | null
          sale_type: Database["public"]["Enums"]["sale_type"] | null
          status: string
          total_amount: number
          warranty_end: string | null
          warranty_start: string | null
        }
        Insert: {
          created_at?: string
          created_by: string
          customer_id?: string | null
          delivery_address?: string | null
          delivery_needed?: boolean | null
          delivery_tracking?: string | null
          discount?: number
          id?: string
          is_warranty?: boolean | null
          monobank_payment_id?: string | null
          notes?: string | null
          partner_id?: string | null
          promo_code_used?: string | null
          return_reason?: string | null
          sale_type?: Database["public"]["Enums"]["sale_type"] | null
          status?: string
          total_amount: number
          warranty_end?: string | null
          warranty_start?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          customer_id?: string | null
          delivery_address?: string | null
          delivery_needed?: boolean | null
          delivery_tracking?: string | null
          discount?: number
          id?: string
          is_warranty?: boolean | null
          monobank_payment_id?: string | null
          notes?: string | null
          partner_id?: string | null
          promo_code_used?: string | null
          return_reason?: string | null
          sale_type?: Database["public"]["Enums"]["sale_type"] | null
          status?: string
          total_amount?: number
          warranty_end?: string | null
          warranty_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          category: string
          created_at: string
          description: string | null
          duration_minutes: number | null
          id: string
          is_visible: boolean
          name: string
          photo_urls: string[] | null
          price: number
          status: string
          updated_at: string
          warranty_days: number | null
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          id?: string
          is_visible?: boolean
          name: string
          photo_urls?: string[] | null
          price?: number
          status?: string
          updated_at?: string
          warranty_days?: number | null
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          duration_minutes?: number | null
          id?: string
          is_visible?: boolean
          name?: string
          photo_urls?: string[] | null
          price?: number
          status?: string
          updated_at?: string
          warranty_days?: number | null
        }
        Relationships: []
      }
      settings: {
        Row: {
          description: string | null
          id: string
          key: string
          value: Json
        }
        Insert: {
          description?: string | null
          id?: string
          key: string
          value?: Json
        }
        Update: {
          description?: string | null
          id?: string
          key?: string
          value?: Json
        }
        Relationships: []
      }
      shop_review_stories: {
        Row: {
          id: string
          category: string
          alt: string
          source: string | null
          position: number
          consent: boolean
          redacted: boolean
          visible: boolean
          version: number
          created_at: string
          created_by: string
          updated_at: string
          updated_by: string
          revoked_at: string | null
        }
        Insert: {
          id: string
          category: string
          alt: string
          source?: string | null
          position?: number
          consent?: boolean
          redacted?: boolean
          visible?: boolean
          created_by: string
          updated_by: string
        }
        Update: {
          category?: string
          alt?: string
          source?: string | null
          position?: number
          consent?: boolean
          redacted?: boolean
          visible?: boolean
          version?: number
          updated_at?: string
          updated_by?: string
          revoked_at?: string | null
        }
        Relationships: []
      }
      shop_banners: {
        Row: {
          badge_text: string | null
          created_at: string
          cta_href: string | null
          cta_label: string | null
          ends_at: string | null
          id: string
          image_url: string | null
          is_active: boolean
          mobile_image_url: string | null
          priority: number
          promo_code: string | null
          secondary_cta_href: string | null
          secondary_cta_label: string | null
          slot: string
          starts_at: string | null
          subtitle: string | null
          target_category: string
          theme: string
          title: string
          updated_at: string
        }
        Insert: {
          badge_text?: string | null
          created_at?: string
          cta_href?: string | null
          cta_label?: string | null
          ends_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          mobile_image_url?: string | null
          priority?: number
          promo_code?: string | null
          secondary_cta_href?: string | null
          secondary_cta_label?: string | null
          slot: string
          starts_at?: string | null
          subtitle?: string | null
          target_category?: string
          theme?: string
          title: string
          updated_at?: string
        }
        Update: {
          badge_text?: string | null
          created_at?: string
          cta_href?: string | null
          cta_label?: string | null
          ends_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          mobile_image_url?: string | null
          priority?: number
          promo_code?: string | null
          secondary_cta_href?: string | null
          secondary_cta_label?: string | null
          slot?: string
          starts_at?: string | null
          subtitle?: string | null
          target_category?: string
          theme?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      shop_bundles: {
        Row: {
          created_at: string
          discount_type: string
          discount_value: number
          ends_at: string | null
          id: string
          is_active: boolean
          priority: number
          starts_at: string | null
          target_accessory_type: string
          title: string
          trigger_device_type: string | null
          trigger_item_type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          discount_type: string
          discount_value: number
          ends_at?: string | null
          id?: string
          is_active?: boolean
          priority?: number
          starts_at?: string | null
          target_accessory_type: string
          title: string
          trigger_device_type?: string | null
          trigger_item_type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          discount_type?: string
          discount_value?: number
          ends_at?: string | null
          id?: string
          is_active?: boolean
          priority?: number
          starts_at?: string | null
          target_accessory_type?: string
          title?: string
          trigger_device_type?: string | null
          trigger_item_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      shop_promotions: {
        Row: {
          applies_to: string
          code: string
          created_at: string
          description: string | null
          discount_type: string
          discount_value: number
          ends_at: string | null
          id: string
          is_active: boolean
          is_public: boolean
          max_discount_amount: number | null
          min_order_amount: number
          starts_at: string | null
          title: string
          updated_at: string
          usage_limit: number | null
          used_count: number
        }
        Insert: {
          applies_to?: string
          code: string
          created_at?: string
          description?: string | null
          discount_type: string
          discount_value: number
          ends_at?: string | null
          id?: string
          is_active?: boolean
          is_public?: boolean
          max_discount_amount?: number | null
          min_order_amount?: number
          starts_at?: string | null
          title: string
          updated_at?: string
          usage_limit?: number | null
          used_count?: number
        }
        Update: {
          applies_to?: string
          code?: string
          created_at?: string
          description?: string | null
          discount_type?: string
          discount_value?: number
          ends_at?: string | null
          id?: string
          is_active?: boolean
          is_public?: boolean
          max_discount_amount?: number | null
          min_order_amount?: number
          starts_at?: string | null
          title?: string
          updated_at?: string
          usage_limit?: number | null
          used_count?: number
        }
        Relationships: []
      }
      store_launch_categories: {
        Row: {
          budget_limit: number
          color: string
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          budget_limit?: number
          color?: string
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          budget_limit?: number
          color?: string
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      store_launch_expenses: {
        Row: {
          amount: number
          category_id: string | null
          created_at: string
          id: string
          paid_at: string | null
          status: string
          title: string
          type: string
          updated_at: string
          url: string | null
        }
        Insert: {
          amount?: number
          category_id?: string | null
          created_at?: string
          id?: string
          paid_at?: string | null
          status?: string
          title: string
          type?: string
          updated_at?: string
          url?: string | null
        }
        Update: {
          amount?: number
          category_id?: string | null
          created_at?: string
          id?: string
          paid_at?: string | null
          status?: string
          title?: string
          type?: string
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_launch_expenses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "store_launch_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      store_launch_milestones: {
        Row: {
          created_at: string
          id: string
          is_completed: boolean
          target_date: string | null
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_completed?: boolean
          target_date?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_completed?: boolean
          target_date?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      store_launch_tasks: {
        Row: {
          assignee: string | null
          category_id: string | null
          created_at: string
          due_date: string | null
          id: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          assignee?: string | null
          category_id?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee?: string | null
          category_id?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_launch_tasks_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "store_launch_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          contact_person: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
        }
        Insert: {
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      staff_notifications: {
        Row: {
          body: string
          created_at: string
          entity_id: string | null
          entity_type: string | null
          href: string
          id: string
          metadata: Json
          title: string
          type: string
        }
        Insert: {
          body: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          href: string
          id?: string
          metadata?: Json
          title: string
          type: string
        }
        Update: {
          body?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          href?: string
          id?: string
          metadata?: Json
          title?: string
          type?: string
        }
        Relationships: []
      }
      staff_notification_reads: {
        Row: {
          notification_id: string
          read_at: string
          user_id: string
        }
        Insert: {
          notification_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          notification_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_notification_reads_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "staff_notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_in_requests: {
        Row: {
          operation?: string | null
          intake_hash?: string | null
          review_version?: number
          review_history?: Json
          draft_id?: string | null
          purchase_id?: string | null
          assessment?: Json | null
          expected_price?: number | null
          battery_health: number | null
          condition_note: string | null
          created_at: string
          customer_name: string
          customer_phone: string
          desired_device_id: string | null
          device_model: string
          estimated_price: number | null
          id: string
          manager_note: string | null
          messenger_contact: string | null
          phone_key: string
          photo_urls: string[]
          preferred_messenger: string | null
          status: string
          storage: string | null
          updated_at: string
        }
        Insert: {
          operation?: string | null
          intake_hash?: string | null
          review_version?: number
          review_history?: Json
          draft_id?: string | null
          purchase_id?: string | null
          assessment?: Json | null
          expected_price?: number | null
          battery_health?: number | null
          condition_note?: string | null
          created_at?: string
          customer_name: string
          customer_phone: string
          desired_device_id?: string | null
          device_model: string
          estimated_price?: number | null
          id?: string
          manager_note?: string | null
          messenger_contact?: string | null
          phone_key: string
          photo_urls?: string[]
          preferred_messenger?: string | null
          status?: string
          storage?: string | null
          updated_at?: string
        }
        Update: {
          operation?: string | null
          intake_hash?: string | null
          review_version?: number
          review_history?: Json
          draft_id?: string | null
          purchase_id?: string | null
          assessment?: Json | null
          expected_price?: number | null
          battery_health?: number | null
          condition_note?: string | null
          created_at?: string
          customer_name?: string
          customer_phone?: string
          desired_device_id?: string | null
          device_model?: string
          estimated_price?: number | null
          id?: string
          manager_note?: string | null
          messenger_contact?: string | null
          phone_key?: string
          photo_urls?: string[]
          preferred_messenger?: string | null
          status?: string
          storage?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_in_requests_desired_device_id_fkey"
            columns: ["desired_device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          life_payout_recipient: string | null
          amount: number
          cashless_channel: string | null
          created_at: string
          created_by: string | null
          description: string | null
          fee_amount: number
          from_id: string | null
          from_type: string
          gross_amount: number | null
          id: string
          reference_id: string | null
          reference_type: string | null
          to_id: string | null
          to_type: string
          payment_method: string | null
          expense_document_id: string | null
          payout_request_id: string | null
          profit_before: number | null
          profit_after: number | null
          expense_request_id: string | null
          expense_reversal_of: string | null
          from_balance_before: number | null
          from_balance_after: number | null
          to_balance_before: number | null
          to_balance_after: number | null
        }
        Insert: {
          amount: number
          cashless_channel?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          fee_amount?: number
          from_id?: string | null
          from_type: string
          gross_amount?: number | null
          id?: string
          reference_id?: string | null
          reference_type?: string | null
          to_id?: string | null
          to_type: string
          payment_method?: string | null
          expense_document_id?: string | null
          payout_request_id?: string | null
          profit_before?: number | null
          profit_after?: number | null
          expense_request_id?: string | null
          expense_reversal_of?: string | null
          from_balance_before?: number | null
          life_payout_recipient?: string | null
          from_balance_after?: number | null
          to_balance_before?: number | null
          to_balance_after?: number | null
        }
        Update: {
          amount?: number
          cashless_channel?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          fee_amount?: number
          from_id?: string | null
          from_type?: string
          gross_amount?: number | null
          id?: string
          reference_id?: string | null
          reference_type?: string | null
          to_id?: string | null
          to_type?: string
          payment_method?: string | null
          expense_document_id?: string | null
          payout_request_id?: string | null
          profit_before?: number | null
          profit_after?: number | null
          expense_request_id?: string | null
          expense_reversal_of?: string | null
          from_balance_before?: number | null
          life_payout_recipient?: string | null
          from_balance_after?: number | null
          to_balance_before?: number | null
          to_balance_after?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      device_diagnostics: {
        Row: {
          android_version: string
          app_version: string | null
          battery_health: string | null
          battery_level: number | null
          battery_temp_c: number | null
          bootloader_status: string | null
          created_at: string
          device_brand: string
          device_id: string | null
          device_model: string
          failed_count: number
          id: string
          imei: string | null
          is_rooted: boolean
          notes: string | null
          overall_status: string
          passed_count: number
          ram_total_gb: number | null
          repair_id: string | null
          results: Json
          sdk_int: number
          serial_number: string | null
          skipped_count: number
          storage_free_gb: number | null
          storage_total_gb: number | null
          system_info: Json
          tester_name: string | null
          usb_debugging_enabled: boolean
        }
        Insert: {
          android_version: string
          app_version?: string | null
          battery_health?: string | null
          battery_level?: number | null
          battery_temp_c?: number | null
          bootloader_status?: string | null
          created_at?: string
          device_brand: string
          device_id?: string | null
          device_model: string
          failed_count?: number
          id?: string
          imei?: string | null
          is_rooted?: boolean
          notes?: string | null
          overall_status?: string
          passed_count?: number
          ram_total_gb?: number | null
          repair_id?: string | null
          results?: Json
          sdk_int: number
          serial_number?: string | null
          skipped_count?: number
          storage_free_gb?: number | null
          storage_total_gb?: number | null
          system_info?: Json
          tester_name?: string | null
          usb_debugging_enabled?: boolean
        }
        Update: {
          android_version?: string
          app_version?: string | null
          battery_health?: string | null
          battery_level?: number | null
          battery_temp_c?: number | null
          bootloader_status?: string | null
          created_at?: string
          device_brand?: string
          device_id?: string | null
          device_model?: string
          failed_count?: number
          id?: string
          imei?: string | null
          is_rooted?: boolean
          notes?: string | null
          overall_status?: string
          passed_count?: number
          ram_total_gb?: number | null
          repair_id?: string | null
          results?: Json
          sdk_int?: number
          serial_number?: string | null
          skipped_count?: number
          storage_free_gb?: number | null
          storage_total_gb?: number | null
          system_info?: Json
          tester_name?: string | null
          usb_debugging_enabled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "device_diagnostics_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_diagnostics_repair_id_fkey"
            columns: ["repair_id"]
            isOneToOne: false
            referencedRelation: "repairs"
            referencedColumns: ["id"]
          },
        ]
      }
      device_passports: {
        Row: {
          activated_at: string | null
          activation_count: number
          client_session_hash: string | null
          created_at: string
          device_id: string | null
          device_snapshot: Json
          diagnostic_id: string | null
          id: string
          installation_id: string | null
          last_seen_at: string | null
          max_activations: number
          passport_type: string
          purchase_price: number | null
          repair_id: string | null
          revoked_reason: string | null
          sale_id: string | null
          sale_item_id: string | null
          status: string
          token_version: number
          updated_at: string
          warranty_end: string
          warranty_start: string
          warranty_terms_snapshot: string | null
          warranty_token_hash: string
        }
        Insert: {
          activated_at?: string | null
          activation_count?: number
          client_session_hash?: string | null
          created_at?: string
          device_id?: string | null
          device_snapshot?: Json
          diagnostic_id?: string | null
          id?: string
          installation_id?: string | null
          last_seen_at?: string | null
          max_activations?: number
          passport_type?: string
          purchase_price?: number | null
          repair_id?: string | null
          revoked_reason?: string | null
          sale_id?: string | null
          sale_item_id?: string | null
          status?: string
          token_version?: number
          updated_at?: string
          warranty_end: string
          warranty_start: string
          warranty_terms_snapshot?: string | null
          warranty_token_hash: string
        }
        Update: {
          activated_at?: string | null
          activation_count?: number
          client_session_hash?: string | null
          created_at?: string
          device_id?: string | null
          device_snapshot?: Json
          diagnostic_id?: string | null
          id?: string
          installation_id?: string | null
          last_seen_at?: string | null
          max_activations?: number
          passport_type?: string
          purchase_price?: number | null
          repair_id?: string | null
          revoked_reason?: string | null
          sale_id?: string | null
          sale_item_id?: string | null
          status?: string
          token_version?: number
          updated_at?: string
          warranty_end?: string
          warranty_start?: string
          warranty_terms_snapshot?: string | null
          warranty_token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_passports_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_passports_diagnostic_id_fkey"
            columns: ["diagnostic_id"]
            isOneToOne: false
            referencedRelation: "device_diagnostics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_passports_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_passports_sale_item_id_fkey"
            columns: ["sale_item_id"]
            isOneToOne: false
            referencedRelation: "sale_items"
            referencedColumns: ["id"]
          },
        ]
      }
      passport_repairs: {
        Row: { passport_id: string; repair_id: string; created_at: string }
        Insert: { passport_id: string; repair_id: string; created_at?: string }
        Update: { passport_id?: string; repair_id?: string; created_at?: string }
        Relationships: [
          {
            foreignKeyName: "passport_repairs_passport_id_fkey"
            columns: ["passport_id"]
            isOneToOne: false
            referencedRelation: "device_passports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "passport_repairs_repair_id_fkey"
            columns: ["repair_id"]
            isOneToOne: false
            referencedRelation: "repairs"
            referencedColumns: ["id"]
          },
        ]
      }
      passport_service_requests: {
        Row: {
          contact_phone: string | null
          created_at: string
          description: string
          device_id: string | null
          id: string
          issue_category: string
          passport_id: string
          self_check_summary: Json | null
          status: string
          updated_at: string
        }
        Insert: {
          contact_phone?: string | null
          created_at?: string
          description: string
          device_id?: string | null
          id?: string
          issue_category?: string
          passport_id: string
          self_check_summary?: Json | null
          status?: string
          updated_at?: string
        }
        Update: {
          contact_phone?: string | null
          created_at?: string
          description?: string
          device_id?: string | null
          id?: string
          issue_category?: string
          passport_id?: string
          self_check_summary?: Json | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "passport_service_requests_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "passport_service_requests_passport_id_fkey"
            columns: ["passport_id"]
            isOneToOne: false
            referencedRelation: "device_passports"
            referencedColumns: ["id"]
          },
        ]
      }
      api_rate_limits: {
        Row: {
          count: number
          key: string
          window_expires_at: string
        }
        Insert: {
          count?: number
          key: string
          window_expires_at: string
        }
        Update: {
          count?: number
          key?: string
          window_expires_at?: string
        }
        Relationships: []
      }
      life_settings: {
        Row: {
          user_id: string
          timezone: string
          week_starts_on: number
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          timezone?: string
          week_starts_on?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          timezone?: string
          week_starts_on?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      life_accounts: {
        Row: {
          id: string
          user_id: string
          name: string
          type: string
          opening_balance_minor: number
          color: string | null
          sort_order: number
          archived_at: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          name: string
          type: string
          opening_balance_minor?: number
          color?: string | null
          sort_order?: number
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          type?: string
          opening_balance_minor?: number
          color?: string | null
          sort_order?: number
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_categories: {
        Row: {
          id: string
          user_id: string
          name: string
          kind: string
          color: string | null
          is_system: boolean
          sort_order: number
          archived_at: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          name: string
          kind: string
          color?: string | null
          is_system?: boolean
          sort_order?: number
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          kind?: string
          color?: string | null
          is_system?: boolean
          sort_order?: number
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_projects: {
        Row: {
          id: string
          user_id: string
          name: string
          passport: Json | null
          color: string | null
          complexity_tier: number
          area: string | null
          sort_order: number
          archived_at: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          name: string
          passport?: Json | null
          color?: string | null
          complexity_tier?: number
          area?: string | null
          sort_order?: number
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          passport?: Json | null
          color?: string | null
          complexity_tier?: number
          area?: string | null
          sort_order?: number
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_tasks: {
        Row: {
          id: string
          user_id: string
          project_id: string | null
          parent_task_id: string | null
          title: string
          notes: string | null
          status: string
          priority: number
          due_date: string | null
          postponement_count: number
          postponement_reason: string | null
          remind_at: string | null
          scheduled_start: string | null
          scheduled_end: string | null
          recurrence_rule: Json | null
          recurrence_series_id: string | null
          recurrence_anchor_date: string | null
          completed_at: string | null
          sort_order: number
          estimated_minutes: number | null
          interruptible: boolean
          area: string | null
          energy_level: number | null
          waiting_on: string | null
          depends_on_task_id: string | null
          complexity_tier: number
          logged_minutes: number
          aim_id: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          project_id?: string | null
          parent_task_id?: string | null
          title: string
          notes?: string | null
          status?: string
          priority?: number
          due_date?: string | null
          postponement_count?: number
          postponement_reason?: string | null
          remind_at?: string | null
          scheduled_start?: string | null
          scheduled_end?: string | null
          recurrence_rule?: Json | null
          recurrence_series_id?: string | null
          recurrence_anchor_date?: string | null
          completed_at?: string | null
          sort_order?: number
          estimated_minutes?: number | null
          interruptible?: boolean
          area?: string | null
          energy_level?: number | null
          waiting_on?: string | null
          depends_on_task_id?: string | null
          complexity_tier?: number
          logged_minutes?: number
          aim_id?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          project_id?: string | null
          parent_task_id?: string | null
          title?: string
          notes?: string | null
          status?: string
          priority?: number
          due_date?: string | null
          postponement_count?: number
          postponement_reason?: string | null
          remind_at?: string | null
          scheduled_start?: string | null
          scheduled_end?: string | null
          recurrence_rule?: Json | null
          recurrence_series_id?: string | null
          recurrence_anchor_date?: string | null
          completed_at?: string | null
          sort_order?: number
          estimated_minutes?: number | null
          interruptible?: boolean
          area?: string | null
          energy_level?: number | null
          waiting_on?: string | null
          depends_on_task_id?: string | null
          complexity_tier?: number
          logged_minutes?: number
          aim_id?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_budgets: {
        Row: {
          id: string
          user_id: string
          category_id: string
          month: string
          planned_minor: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          user_id: string
          category_id: string
          month: string
          planned_minor: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          category_id?: string
          month?: string
          planned_minor?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      life_budget_plans: {
        Row: {
          user_id: string
          revision: number
          body: Json
          updated_at: string
        }
        Insert: {
          user_id: string
          revision: number
          body: Json
          updated_at?: string
        }
        Update: {
          user_id?: string
          revision?: number
          body?: Json
          updated_at?: string
        }
        Relationships: []
      }
      life_recurring: {
        Row: {
          id: string
          user_id: string
          kind: string
          amount_minor: number
          account_id: string
          category_id: string
          note: string | null
          freq: string
          interval: number
          anchor_date: string
          next_occurrence: string
          end_date: string | null
          active: boolean
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          kind: string
          amount_minor: number
          account_id: string
          category_id: string
          note?: string | null
          freq: string
          interval?: number
          anchor_date: string
          next_occurrence: string
          end_date?: string | null
          active?: boolean
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          kind?: string
          amount_minor?: number
          account_id?: string
          category_id?: string
          note?: string | null
          freq?: string
          interval?: number
          anchor_date?: string
          next_occurrence?: string
          end_date?: string | null
          active?: boolean
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_transactions: {
        Row: {
          id: string
          user_id: string
          kind: string
          amount_minor: number
          account_id: string
          to_account_id: string | null
          category_id: string | null
          occurred_on: string
          note: string | null
          recurring_id: string | null
          crm_payout_id: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          kind: string
          amount_minor: number
          account_id: string
          to_account_id?: string | null
          category_id?: string | null
          occurred_on: string
          note?: string | null
          recurring_id?: string | null
          crm_payout_id?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          kind?: string
          amount_minor?: number
          account_id?: string
          to_account_id?: string | null
          category_id?: string | null
          occurred_on?: string
          note?: string | null
          recurring_id?: string | null
          crm_payout_id?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_sinking_funds: {
        Row: {
          id: string
          user_id: string
          name: string
          target_minor: number
          target_date: string | null
          color: string | null
          archived_at: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          name: string
          target_minor: number
          target_date?: string | null
          color?: string | null
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          target_minor?: number
          target_date?: string | null
          color?: string | null
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_fund_contributions: {
        Row: {
          id: string
          user_id: string
          fund_id: string
          amount_minor: number
          occurred_on: string
          note: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          fund_id: string
          amount_minor: number
          occurred_on: string
          note?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          fund_id?: string
          amount_minor?: number
          occurred_on?: string
          note?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_assets: {
        Row: {
          id: string
          user_id: string
          name: string
          type: string
          acquired_on: string
          note: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          name: string
          type: string
          acquired_on: string
          note?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          type?: string
          acquired_on?: string
          note?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_asset_valuations: {
        Row: {
          id: string
          user_id: string
          asset_id: string
          valued_on: string
          value_minor: number
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          asset_id: string
          valued_on: string
          value_minor: number
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          asset_id?: string
          valued_on?: string
          value_minor?: number
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_debts: {
        Row: {
          id: string
          user_id: string
          direction: string
          counterparty: string
          principal_minor: number
          interest_rate_bps: number | null
          start_date: string
          due_date: string | null
          minimum_payment_minor: number | null
          payment_day: number | null
          note: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          direction: string
          counterparty: string
          principal_minor: number
          interest_rate_bps?: number | null
          start_date: string
          due_date?: string | null
          minimum_payment_minor?: number | null
          payment_day?: number | null
          note?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          direction?: string
          counterparty?: string
          principal_minor?: number
          interest_rate_bps?: number | null
          start_date?: string
          due_date?: string | null
          minimum_payment_minor?: number | null
          payment_day?: number | null
          note?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_debt_payments: {
        Row: {
          id: string
          user_id: string
          debt_id: string
          amount_minor: number
          principal_minor: number | null
          interest_minor: number | null
          fee_minor: number | null
          carry_interest_minor: number | null
          paid_on: string
          account_id: string | null
          transaction_id: string | null
          note: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          debt_id: string
          amount_minor: number
          principal_minor?: number | null
          interest_minor?: number | null
          fee_minor?: number | null
          carry_interest_minor?: number | null
          paid_on: string
          account_id?: string | null
          transaction_id?: string | null
          note?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          debt_id?: string
          amount_minor?: number
          principal_minor?: number | null
          interest_minor?: number | null
          fee_minor?: number | null
          carry_interest_minor?: number | null
          paid_on?: string
          account_id?: string | null
          transaction_id?: string | null
          note?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_debt_terms: {
        Row: {
          debt_id: string
          user_id: string
          revision: number
          previous_revision: number | null
          interest_rate_bps: number | null
          minimum_payment_minor: number | null
          payment_day: number | null
          due_date: string | null
          partial_start: boolean
          recorded_at: string
        }
        Insert: {
          debt_id: string
          user_id: string
          revision: number
          previous_revision?: number | null
          interest_rate_bps?: number | null
          minimum_payment_minor?: number | null
          payment_day?: number | null
          due_date?: string | null
          partial_start?: boolean
          recorded_at?: string
        }
        Update: {
          debt_id?: string
          user_id?: string
          revision?: number
          previous_revision?: number | null
          interest_rate_bps?: number | null
          minimum_payment_minor?: number | null
          payment_day?: number | null
          due_date?: string | null
          partial_start?: boolean
          recorded_at?: string
        }
        Relationships: []
      }
      life_cash_reconciliations: {
        Row: {
          id: string
          user_id: string
          account_id: string
          occurred_on: string
          expected_minor: number
          actual_minor: number
          correction_minor: number
          transaction_id: string | null
          created_at: string
        }
        Insert: {
          id: string
          user_id: string
          account_id: string
          occurred_on: string
          expected_minor: number
          actual_minor: number
          correction_minor: number
          transaction_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          account_id?: string
          occurred_on?: string
          expected_minor?: number
          actual_minor?: number
          correction_minor?: number
          transaction_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      life_plans: {
        Row: {
          user_id: string
          revision: number
          body: Json
          sleep_history: Json
          updated_at: string
        }
        Insert: {
          user_id: string
          revision: number
          body: Json
          sleep_history?: Json
          updated_at?: string
        }
        Update: {
          user_id?: string
          revision?: number
          body?: Json
          sleep_history?: Json
          updated_at?: string
        }
        Relationships: []
      }
      life_journal_media: {
        Row: {
          user_id: string
          entry_id: string
          id: string
          mime: string
          payload: string
          created_at: string
        }
        Insert: {
          user_id: string
          entry_id: string
          id: string
          mime: string
          payload: string
          created_at?: string
        }
        Update: {
          user_id?: string
          entry_id?: string
          id?: string
          mime?: string
          payload?: string
          created_at?: string
        }
        Relationships: []
      }
      life_aims: {
        Row: {
          id: string
          user_id: string
          kind: string
          parent_id: string | null
          title: string
          description: string
          motivation: string
          area: string
          horizon_years: number | null
          complexity_tier: number
          sprint_weeks: number | null
          obstacle: string
          if_then_plan: string
          cover_preset: string
          cover_url: string | null
          target_date: string | null
          target_value: number | null
          current_value: number
          unit: string
          estimated_cost_minor: number | null
          sinking_fund_id: string | null
          sort_order: number
          done_at: string | null
          archived_at: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          kind: string
          parent_id?: string | null
          title: string
          description?: string
          motivation?: string
          area?: string
          horizon_years?: number | null
          complexity_tier?: number
          sprint_weeks?: number | null
          obstacle?: string
          if_then_plan?: string
          cover_preset?: string
          cover_url?: string | null
          target_date?: string | null
          target_value?: number | null
          current_value?: number
          unit?: string
          estimated_cost_minor?: number | null
          sinking_fund_id?: string | null
          sort_order?: number
          done_at?: string | null
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          kind?: string
          parent_id?: string | null
          title?: string
          description?: string
          motivation?: string
          area?: string
          horizon_years?: number | null
          complexity_tier?: number
          sprint_weeks?: number | null
          obstacle?: string
          if_then_plan?: string
          cover_preset?: string
          cover_url?: string | null
          target_date?: string | null
          target_value?: number | null
          current_value?: number
          unit?: string
          estimated_cost_minor?: number | null
          sinking_fund_id?: string | null
          sort_order?: number
          done_at?: string | null
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_aim_projects: {
        Row: {
          user_id: string
          aim_id: string
          project_id: string
          created_at: string
        }
        Insert: {
          user_id: string
          aim_id: string
          project_id: string
          created_at?: string
        }
        Update: {
          user_id?: string
          aim_id?: string
          project_id?: string
          created_at?: string
        }
        Relationships: []
      }
      life_project_events: {
        Row: {
          id: string
          user_id: string
          project_id: string
          kind: string
          occurred_on: string
          body: string
          minutes: number | null
          link_url: string | null
          dependency_project_id: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          project_id: string
          kind: string
          occurred_on: string
          body: string
          minutes?: number | null
          link_url?: string | null
          dependency_project_id?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          project_id?: string
          kind?: string
          occurred_on?: string
          body?: string
          minutes?: number | null
          link_url?: string | null
          dependency_project_id?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_task_collections: {
        Row: {
          id: string
          user_id: string
          name: string
          icon: string
          filters: Json
          sort_order: number
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          name: string
          icon?: string
          filters?: Json
          sort_order?: number
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          icon?: string
          filters?: Json
          sort_order?: number
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_habits: {
        Row: {
          id: string
          user_id: string
          title: string
          area: string
          kind: string
          target_value: number | null
          unit: string
          cost_per_unit_minor: number | null
          color: string | null
          complexity_tier: number
          weekly_target: number
          mini_label: string
          plus_label: string
          elite_label: string
          mini_value: number | null
          plus_value: number | null
          elite_value: number | null
          steps: Json
          linked_aim_id: string | null
          sort_order: number
          archived_at: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          title: string
          area?: string
          kind?: string
          target_value?: number | null
          unit?: string
          cost_per_unit_minor?: number | null
          color?: string | null
          complexity_tier?: number
          weekly_target?: number
          mini_label?: string
          plus_label?: string
          elite_label?: string
          mini_value?: number | null
          plus_value?: number | null
          elite_value?: number | null
          steps?: Json
          linked_aim_id?: string | null
          sort_order?: number
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          area?: string
          kind?: string
          target_value?: number | null
          unit?: string
          cost_per_unit_minor?: number | null
          color?: string | null
          complexity_tier?: number
          weekly_target?: number
          mini_label?: string
          plus_label?: string
          elite_label?: string
          mini_value?: number | null
          plus_value?: number | null
          elite_value?: number | null
          steps?: Json
          linked_aim_id?: string | null
          sort_order?: number
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_habit_logs: {
        Row: {
          id: string
          user_id: string
          habit_id: string
          logged_on: string
          value: number
          tier_level: number
          note: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          user_id: string
          habit_id: string
          logged_on: string
          value?: number
          tier_level?: number
          note?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          habit_id?: string
          logged_on?: string
          value?: number
          tier_level?: number
          note?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      life_task_templates: {
        Row: {
          id: string
          user_id: string
          title: string
          complexity_tier: number
          estimated_minutes: number
          interruptible: boolean
          area: string | null
          project_id: string | null
          steps: Json
          preferred_modes: string[]
          sort_order: number
          archived_at: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          title: string
          complexity_tier?: number
          estimated_minutes?: number
          interruptible?: boolean
          area?: string | null
          project_id?: string | null
          steps?: Json
          preferred_modes?: string[]
          sort_order?: number
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          complexity_tier?: number
          estimated_minutes?: number
          interruptible?: boolean
          area?: string | null
          project_id?: string | null
          steps?: Json
          preferred_modes?: string[]
          sort_order?: number
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_area_entities: {
        Row: {
          id: string
          user_id: string
          area: string
          kind: string
          title: string
          notes: string
          metadata: Json
          archived_at: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          area: string
          kind: string
          title: string
          notes?: string
          metadata?: Json
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          area?: string
          kind?: string
          title?: string
          notes?: string
          metadata?: Json
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_area_events: {
        Row: {
          id: string
          user_id: string
          area: string
          kind: string
          entity_id: string | null
          project_id: string | null
          aim_id: string | null
          task_id: string | null
          transaction_id: string | null
          title: string
          body: string
          occurred_on: string
          due_date: string | null
          completed_at: string | null
          metric_value: number | null
          estimate_minor: number | null
          reserve_in_budget: boolean
          facts: Json
          archived_at: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          area: string
          kind: string
          entity_id?: string | null
          project_id?: string | null
          aim_id?: string | null
          task_id?: string | null
          transaction_id?: string | null
          title: string
          body?: string
          occurred_on: string
          due_date?: string | null
          completed_at?: string | null
          metric_value?: number | null
          estimate_minor?: number | null
          reserve_in_budget?: boolean
          facts?: Json
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          area?: string
          kind?: string
          entity_id?: string | null
          project_id?: string | null
          aim_id?: string | null
          task_id?: string | null
          transaction_id?: string | null
          title?: string
          body?: string
          occurred_on?: string
          due_date?: string | null
          completed_at?: string | null
          metric_value?: number | null
          estimate_minor?: number | null
          reserve_in_budget?: boolean
          facts?: Json
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_measurements: {
        Row: {
          id: string
          user_id: string
          day: string
          source: string
          weight_grams: number | null
          steps: number | null
          sleep_minutes: number | null
          energy: number | null
          training_minutes: number | null
          note: string
          synced_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          user_id: string
          day: string
          source?: string
          weight_grams?: number | null
          steps?: number | null
          sleep_minutes?: number | null
          energy?: number | null
          training_minutes?: number | null
          note?: string
          synced_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          day?: string
          source?: string
          weight_grams?: number | null
          steps?: number | null
          sleep_minutes?: number | null
          energy?: number | null
          training_minutes?: number | null
          note?: string
          synced_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      life_meals: {
        Row: {
          id: string
          user_id: string
          day: string
          recipe_key: string | null
          title: string
          tenths: number
          kcal: number | null
          protein_g: number | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          day: string
          recipe_key?: string | null
          title: string
          tenths?: number
          kcal?: number | null
          protein_g?: number | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          day?: string
          recipe_key?: string | null
          title?: string
          tenths?: number
          kcal?: number | null
          protein_g?: number | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_day_rules: {
        Row: {
          id: string
          user_id: string
          title: string
          enabled: boolean
          priority: number
          conditions: Json
          action: Json
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id: string
          user_id: string
          title: string
          enabled?: boolean
          priority?: number
          conditions?: Json
          action?: Json
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          enabled?: boolean
          priority?: number
          conditions?: Json
          action?: Json
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      life_profile: {
        Row: {
          user_id: string
          portrait: Json
          visions: Json
          observations: Json
          principles: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          portrait?: Json
          visions?: Json
          observations?: Json
          principles?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          portrait?: Json
          visions?: Json
          observations?: Json
          principles?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      post_crm_inventory_receipt: {
        Args: {
          p_actor: string; p_request: string; p_kind: string; p_item: string
          p_quantity: number; p_amount: number; p_mode: string
          p_safe: string | null; p_method: string | null; p_due: string | null; p_note: string | null
        }
        Returns: string
      }
      post_crm_sale: {
        Args: { p_actor: string; p_request: string; p_kind: string; p_input: Json }
        Returns: string
      }
      reverse_crm_sale: {
        Args: { p_actor: string; p_sale: string; p_reason: string }
        Returns: string
      }
      apply_crm_fund_delta: {
        Args: { p_reinvest: number; p_profit: number }
        Returns: undefined
      }
      post_crm_owner_payout: {
        Args: { p_actor: string; p_request: string; p_register: string; p_amount: number; p_description: string; p_self: boolean }
        Returns: string
      }
      post_crm_expense: {
        Args: { p_actor: string; p_request: string; p_register: string; p_category: string; p_amount: number; p_description: string }
        Returns: string
      }
      reverse_crm_expense: {
        Args: { p_actor: string; p_transaction: string; p_reason: string }
        Returns: string
      }
      mark_all_staff_notifications_read: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      checkout_care_sale: { Args: {p_actor: string; p_sale: Json; p_care: Json}; Returns: string }
      issue_shop_care: { Args: {p_actor:string; p_sale:string; p_day:string}; Returns:string }
      shop_repair_models: {Args: Record<never, never>; Returns: Json}
      save_shop_repair_model: {
        Args: {p_actor:string; p_id:string | null; p_revision:number; p_category:string; p_brand:string; p_label:string; p_costs:Json}
        Returns: string
      }
      set_shop_care_price: {
        Args: { p_actor: string; p_device: string; p_kind: string; p_revision: number; p_offer: Json }
        Returns: number
      }
      shop_care_prices: {
        Args: { p_device: string | null; p_history?: boolean }
        Returns: Json
      }
      save_repair_followup: {
        Args: {
          p_id: string
          p_revision: number
          p_status: string
          p_price: number
          p_contact: string
          p_part: string
          p_channel: string
          p_received: boolean
        }
        Returns: number
      }
      check_rate_limit: {
        Args: {
          p_key: string
          p_max: number
          p_window_seconds: number
        }
        Returns: boolean
      }
      account_apply: {
        Args: {
          p_amount: number
          p_id: string
          p_method: string
          p_type: string
        }
        Returns: {
          o_balance_after: number
          o_balance_before: number
          o_method: string
          o_name: string
        }[]
      }
      adjust_accessory_stock: {
        Args: { accessory_id: string; qty: number }
        Returns: number
      }
      adjust_part_stock:
        | {
            Args: {
              amount_delta: number
              p_description: string
              p_id: string
              p_user_id: string
            }
            Returns: undefined
          }
        | { Args: { part_id: string; qty: number }; Returns: number }
      create_expense: {
        Args: {
          amount: number
          category_id: string
          description: string
          paid_from_safe_id: string
          user_id: string
        }
        Returns: undefined
      }
      delete_sale: { Args: { sale_id_to_delete: string }; Returns: undefined }
      delete_transaction: {
        Args: { transaction_id_to_delete: string }
        Returns: undefined
      }
      distribute_register_funds: {
        Args: {
          amount: number
          cash_register_id: string
          desc_text: string
          growth_amount: number
          net_profit_amount: number
          opex_amount: number
          user_id: string
        }
        Returns: undefined
      }
      get_inventory_stockout_forecast: {
        Args: never
        Returns: {
          avg_daily_demand: number
          current_stock: number
          days_until_stockout: number
          item_id: string
          item_name: string
          item_type: string
          margin_percent: number
          restock_urgency: string
        }[]
      }
      get_model_demand_analytics: {
        Args: { days_back?: number }
        Returns: {
          avg_days_to_sell: number
          avg_margin: number
          brand: string
          demand_score: number
          model: string
          repair_count: number
          sold_count: number
        }[]
      }
      get_revenue_heatmap: {
        Args: { days_back?: number }
        Returns: {
          avg_check: number
          dow: number
          hour_of_day: number
          total_revenue: number
          tx_count: number
        }[]
      }
      review_shop_trade: {
        Args: { p_id: string; p_version: number; p_input: Json }
        Returns: Json
      }
      pay_purchase_atomic: {
        Args: { p_id: string; p_safe_id: string; user_id: string }
        Returns: undefined
      }
      pay_repair: {
        Args: {
          p_amount: number
          p_cash_register_id: string
          p_repair_id: string
          p_user_id: string
        }
        Returns: undefined
      }
      purchase_inventory_item: {
        Args: {
          amount: number
          description: string
          item_id: string
          item_type: string
          safe_id: string
          user_id: string
        }
        Returns: undefined
      }
      recalculate_customer_stats: {
        Args: { cust_id: string }
        Returns: undefined
      }
      receive_part_transit: {
        Args: { p_part_id: string; p_quantity?: number }
        Returns: undefined
      }
      receive_purchase_atomic: { Args: { p_id: string }; Returns: undefined }
      refund_repair_payment: {
        Args: { p_transaction_id: string }
        Returns: undefined
      }
      refund_sale: { Args: { sale_id_to_refund: string }; Returns: undefined }
      sales_analytics: {
        Args: { p_bucket?: string; p_from?: string; p_to?: string }
        Returns: Json
      }
      search_sales_ids: {
        Args: {
          p_category?: string
          p_limit?: number
          p_offset?: number
          p_payment?: string
          p_query?: string
        }
        Returns: {
          sale_id: string
          total_count: number
        }[]
      }
      sell_accessory: {
        Args: { accessory_id: string; qty: number }
        Returns: boolean
      }
      top_up_safe: {
        Args: {
          p_amount: number
          p_desc_text: string
          p_safe_id: string
          p_user_id: string
        }
        Returns: undefined
      }
      transfer_funds: {
        Args: {
          amount: number
          desc_text: string
          from_id: string
          from_type: string
          to_id: string
          to_type: string
          user_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      device_condition: "perfect" | "good" | "fair" | "poor" | "damaged"
      device_source:
        | "trade_in"
        | "buyout"
        | "supplier"
        | "olx"
        | "marketplace"
        | "customer_return"
        | "other"
      payment_status: "unpaid" | "paid" | "partial"
      repair_source:
        | "walk_in"
        | "phone"
        | "online"
        | "marketplace"
        | "site_booking"
        | "care_app"
      sale_type: "retail" | "wholesale" | "online"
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
    Enums: {
      device_condition: ["perfect", "good", "fair", "poor", "damaged"],
      device_source: [
        "trade_in",
        "buyout",
        "supplier",
        "olx",
        "marketplace",
        "customer_return",
        "other",
      ],
      payment_status: ["unpaid", "paid", "partial"],
      repair_source: ["walk_in", "phone", "online", "marketplace"],
      sale_type: ["retail", "wholesale", "online"],
    },
  },
} as const
