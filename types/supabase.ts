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
      current_rolls: {
        Row: {
          created_at: string
          roll: Json
          room_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          roll: Json
          room_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          roll?: Json
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "current_rolls_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: true
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      entitlements: {
        Row: {
          created_at: string
          id: string
          item_id: string
          source: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          source?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      friendships: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          status: string
        }
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          status?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          status?: string
        }
        Relationships: []
      }
      game_events: {
        Row: {
          created_at: string
          id: string
          payload: Json
          room_id: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          payload?: Json
          room_id: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          payload?: Json
          room_id?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_events_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      match_results: {
        Row: {
          created_at: string
          id: string
          placement: number
          players_count: number
          room_id: string
          trophies_delta: number
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          placement: number
          players_count: number
          room_id: string
          trophies_delta: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          placement?: number
          players_count?: number
          room_id?: string
          trophies_delta?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_results_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      player_stats: {
        Row: {
          best_streak: number
          games_ranked: number
          streak: number
          trophies: number
          updated_at: string
          user_id: string
          wins: number
        }
        Insert: {
          best_streak?: number
          games_ranked?: number
          streak?: number
          trophies?: number
          updated_at?: string
          user_id: string
          wins?: number
        }
        Update: {
          best_streak?: number
          games_ranked?: number
          streak?: number
          trophies?: number
          updated_at?: string
          user_id?: string
          wins?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_skull: string | null
          avatar_tint: string | null
          created_at: string
          display_name: string
          friend_code: string | null
          id: string
        }
        Insert: {
          avatar_skull?: string | null
          avatar_tint?: string | null
          created_at?: string
          display_name: string
          friend_code?: string | null
          id: string
        }
        Update: {
          avatar_skull?: string | null
          avatar_tint?: string | null
          created_at?: string
          display_name?: string
          friend_code?: string | null
          id?: string
        }
        Relationships: []
      }
      room_players: {
        Row: {
          id: string
          is_active: boolean
          lives: number
          room_id: string
          turn_order: number
          user_id: string
        }
        Insert: {
          id?: string
          is_active?: boolean
          lives?: number
          room_id: string
          turn_order?: number
          user_id: string
        }
        Update: {
          id?: string
          is_active?: boolean
          lives?: number
          room_id?: string
          turn_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_players_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          code: string
          created_at: string
          cup_color: string
          current_declaration: number | null
          current_turn_user_id: string | null
          host_id: string
          id: string
          max_players: number
          previous_turn_user_id: string | null
          ranked_finalized: boolean
          status: string
          super_cups: boolean
          table_style: string
          turn_direction: number
          turn_started_at: string | null
          type: string
        }
        Insert: {
          code: string
          created_at?: string
          cup_color?: string
          current_declaration?: number | null
          current_turn_user_id?: string | null
          host_id: string
          id?: string
          max_players?: number
          previous_turn_user_id?: string | null
          ranked_finalized?: boolean
          status?: string
          super_cups?: boolean
          table_style?: string
          turn_direction?: number
          turn_started_at?: string | null
          type?: string
        }
        Update: {
          code?: string
          created_at?: string
          cup_color?: string
          current_declaration?: number | null
          current_turn_user_id?: string | null
          host_id?: string
          id?: string
          max_players?: number
          previous_turn_user_id?: string | null
          ranked_finalized?: boolean
          status?: string
          super_cups?: boolean
          table_style?: string
          turn_direction?: number
          turn_started_at?: string | null
          type?: string
        }
        Relationships: []
      }
      super_cup_uses: {
        Row: {
          consumed: boolean
          created_at: string
          cup_id: string
          room_id: string
          user_id: string
        }
        Insert: {
          consumed?: boolean
          created_at?: string
          cup_id: string
          room_id: string
          user_id: string
        }
        Update: {
          consumed?: boolean
          created_at?: string
          cup_id?: string
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "super_cup_uses_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_client_request: { Args: never; Returns: boolean }
      is_room_member: { Args: { p_room_id: string }; Returns: boolean }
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

