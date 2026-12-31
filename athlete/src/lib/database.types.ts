
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "audio_to_delete": {
                  Row: {
                    "path": string,"queued_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "path": string,"queued_at"?: string
                  }
                  Update: {
                    "path"?: string,"queued_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"blocked_senders": {
                  Row: {
                    "blocked_at": string,"circle_id": string,"id": string,"sender_key_hash": string,"sender_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_at"?: string,"circle_id": string,"id"?: string,"sender_key_hash": string,"sender_name": string
                  }
                  Update: {
                    "blocked_at"?: string,"circle_id"?: string,"id"?: string,"sender_key_hash"?: string,"sender_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocked_senders_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    }
                  ]
                },"circles": {
                  Row: {
                    "athlete_name": string,"created_at": string,"finish_date": string,"id": string,"name": string,"owner_id": string,"owner_token": string,"session_words": Json | null,"share_token": string,"show_titles": boolean,"sport": string,"circle_words": Json | null
                  }
                  ComputedFields: "circle_words"
                  Insert: {
                    "athlete_name"?: string,"created_at"?: string,"finish_date": string,"id"?: string,"name": string,"owner_id"?: string,"owner_token"?: string,"session_words"?: Json | null,"share_token"?: string,"show_titles"?: boolean,"sport"?: string
                  }
                  Update: {
                    "athlete_name"?: string,"created_at"?: string,"finish_date"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"owner_token"?: string,"session_words"?: Json | null,"share_token"?: string,"show_titles"?: boolean,"sport"?: string
                  }
                  Relationships: [
                    
                  ]
                },"early_access": {
                  Row: {
                    "consented_at": string,"email": string,"source": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consented_at"?: string,"email": string,"source"?: string
                  }
                  Update: {
                    "consented_at"?: string,"email"?: string,"source"?: string
                  }
                  Relationships: [
                    
                  ]
                },"events": {
                  Row: {
                    "circle_id": string | null,"created_at": string,"from_circle_id": string | null,"id": number,"kind": string,"source": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "circle_id"?: string | null,"created_at"?: string,"from_circle_id"?: string | null,"id"?: never,"kind": string,"source"?: string | null
                  }
                  Update: {
                    "circle_id"?: string | null,"created_at"?: string,"from_circle_id"?: string | null,"id"?: never,"kind"?: string,"source"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_from_circle_id_fkey"
      columns: ["from_circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    }
                  ]
                },"feedback": {
                  Row: {
                    "body": string,"created_at": string,"email": string | null,"id": number,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"email"?: string | null,"id"?: never,"role": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"email"?: string | null,"id"?: never,"role"?: string
                  }
                  Relationships: [
                    
                  ]
                },"note_contacts": {
                  Row: {
                    "contact": string,"created_at": string,"note_id": string,"notified_at": string | null,"stop_token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact": string,"created_at"?: string,"note_id": string,"notified_at"?: string | null,"stop_token"?: string
                  }
                  Update: {
                    "contact"?: string,"created_at"?: string,"note_id"?: string,"notified_at"?: string | null,"stop_token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "note_contacts_note_id_fkey"
      columns: ["note_id"]
isOneToOne: true
      referencedRelation: "notes"
      referencedColumns: ["id"]
    }
                  ]
                },"note_replies": {
                  Row: {
                    "audio_path": string | null,"body": string | null,"created_at": string,"duration_ms": number | null,"kind": string,"note_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audio_path"?: string | null,"body"?: string | null,"created_at"?: string,"duration_ms"?: number | null,"kind": string,"note_id": string
                  }
                  Update: {
                    "audio_path"?: string | null,"body"?: string | null,"created_at"?: string,"duration_ms"?: number | null,"kind"?: string,"note_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "note_replies_note_id_fkey"
      columns: ["note_id"]
isOneToOne: true
      referencedRelation: "notes"
      referencedColumns: ["id"]
    }
                  ]
                },"notes": {
                  Row: {
                    "audio_path": string | null,"body": string | null,"circle_id": string,"created_at": string,"delete_token_hash": string | null,"due_on": string | null,"duration_ms": number | null,"heard_at": string | null,"held_reason": string | null,"hidden_at": string | null,"id": string,"kind": string,"resurfaced_on": string | null,"sender_key_hash": string | null,"sender_name": string,"session_id": string | null,"thanked_at": string | null,"sender_of": string | null
                  }
                  ComputedFields: "sender_of"
                  Insert: {
                    "audio_path"?: string | null,"body"?: string | null,"circle_id": string,"created_at"?: string,"delete_token_hash"?: string | null,"due_on"?: string | null,"duration_ms"?: number | null,"heard_at"?: string | null,"held_reason"?: string | null,"hidden_at"?: string | null,"id"?: string,"kind"?: string,"resurfaced_on"?: string | null,"sender_key_hash"?: string | null,"sender_name": string,"session_id"?: string | null,"thanked_at"?: string | null
                  }
                  Update: {
                    "audio_path"?: string | null,"body"?: string | null,"circle_id"?: string,"created_at"?: string,"delete_token_hash"?: string | null,"due_on"?: string | null,"duration_ms"?: number | null,"heard_at"?: string | null,"held_reason"?: string | null,"hidden_at"?: string | null,"id"?: string,"kind"?: string,"resurfaced_on"?: string | null,"sender_key_hash"?: string | null,"sender_name"?: string,"session_id"?: string | null,"thanked_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notes_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notes_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"photos_to_delete": {
                  Row: {
                    "path": string,"queued_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "path": string,"queued_at"?: string
                  }
                  Update: {
                    "path"?: string,"queued_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"posts": {
                  Row: {
                    "circle_id": string,"created_at": string,"hidden_at": string | null,"id": string,"line": string | null,"photo_path": string | null,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "circle_id": string,"created_at"?: string,"hidden_at"?: string | null,"id"?: string,"line"?: string | null,"photo_path"?: string | null,"session_id": string
                  }
                  Update: {
                    "circle_id"?: string,"created_at"?: string,"hidden_at"?: string | null,"id"?: string,"line"?: string | null,"photo_path"?: string | null,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "posts_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "posts_session_id_fkey"
      columns: ["session_id"]
isOneToOne: true
      referencedRelation: "sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"last_nudged_at": string | null,"last_nudged_on": string | null,"last_reminded_on": string | null,"names_only": boolean,"nudge_hour": number,"owner_id": string,"p256dh": string,"time_zone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"last_nudged_at"?: string | null,"last_nudged_on"?: string | null,"last_reminded_on"?: string | null,"names_only"?: boolean,"nudge_hour"?: number,"owner_id"?: string,"p256dh": string,"time_zone": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"last_nudged_at"?: string | null,"last_nudged_on"?: string | null,"last_reminded_on"?: string | null,"names_only"?: boolean,"nudge_hour"?: number,"owner_id"?: string,"p256dh"?: string,"time_zone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"roadmap_votes": {
                  Row: {
                    "created_at": string,"id": number,"item": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"item": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"item"?: string
                  }
                  Relationships: [
                    
                  ]
                },"screening_words": {
                  Row: {
                    "lang": string,"phrase": string
                  }
                  ComputedFields: never
                  Insert: {
                    "lang": string,"phrase": string
                  }
                  Update: {
                    "lang"?: string,"phrase"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sessions": {
                  Row: {
                    "circle_id": string,"day": string,"done_at": string | null,"id": string,"kind": string,"minutes": number,"not_today_at": string | null,"starts_at": string | null,"title": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "circle_id": string,"day": string,"done_at"?: string | null,"id"?: string,"kind": string,"minutes": number,"not_today_at"?: string | null,"starts_at"?: string | null,"title"?: string | null
                  }
                  Update: {
                    "circle_id"?: string,"day"?: string,"done_at"?: string | null,"id"?: string,"kind"?: string,"minutes"?: number,"not_today_at"?: string | null,"starts_at"?: string | null,"title"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sessions_circle_id_fkey"
      columns: ["circle_id"]
isOneToOne: false
      referencedRelation: "circles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "circle_sources": {
                  Row: {
                    "circles": number | null,"from_a_sender_link": number | null,"source": string | null,"week": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"roadmap_tally": {
                  Row: {
                    "item": string,"votes": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "add_note_contact":
{ Args: { "p_contact": string,"p_note_id": string }; Returns: undefined
                           },
"ask_opened_email":
{ Args: { "p_delete_token": string,"p_email": string }; Returns: boolean
                           },
"assert_circle_owner":
{ Args: { "p_circle_id": string }; Returns: undefined
                           },
"assert_opened_own_note":
{ Args: { "p_note_id": string }; Returns: string
                           },
"audio_purged":
{ Args: { "p_paths": (string)[] }; Returns: undefined
                           },
"audio_to_purge":
{ Args: { "p_limit"?: number }; Returns: {
              "path": string
            }[]
                           },
"call_korda_cron":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"can_upload_audio":
{ Args: { "p_name": string }; Returns: boolean
                           },
"circle_words":
{ Args: { "c": Omit<Database["public"]['Tables']["circles"]['Row'], Database["public"]['Tables']["circles"]['ComputedFields']> }; Returns: Json
                           },
"claim_circle":
{ Args: { "p_owner_token": string }; Returns: string
                           },
"default_session_words":
{ Args: { "p_sport": string }; Returns: Json
                           },
"delete_circle":
{ Args: { "p_circle_id": string }; Returns: undefined
                           },
"delete_idle_anonymous_users":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"get_circle_by_token":
{ Args: { "p_token": string }; Returns: {
              "athlete_name": string,"finish_date": string,"name": string,"sessions_together": number,"words": Json
            }[]
                           },
"get_plan_by_token":
{ Args: { "p_token": string }; Returns: {
              "day": string,"id": string,"kind": string,"messages": number,"minutes": number,"title": string
            }[]
                           },
"hide_note":
{ Args: { "p_hidden"?: boolean,"p_note_id": string }; Returns: undefined
                           },
"import_plan":
{ Args: { "p_circle_id": string,"p_from": string,"p_sessions": Json }; Returns: number
                           },
"join_early_access":
{ Args: { "p_email": string,"p_source"?: string }; Returns: undefined
                           },
"korda_cron_settings":
{ Args: Record<PropertyKey, never>; Returns: {
              "cron_secret": string,"vapid_private": string,"vapid_public": string
            }[]
                           },
"korda_mail_settings":
{ Args: Record<PropertyKey, never>; Returns: {
              "mail_from": string,"resend_key": string
            }[]
                           },
"korda_save_vapid":
{ Args: { "p_private": string,"p_public": string }; Returns: undefined
                           },
"leave_feedback":
{ Args: { "p_body": string,"p_email"?: string,"p_role": string }; Returns: undefined
                           },
"log_event":
{ Args: { "p_circle_id": string,"p_kind": string }; Returns: undefined
                           },
"log_link_opened":
{ Args: { "p_token": string }; Returns: undefined
                           },
"mark_note_heard":
{ Args: { "p_heard_at"?: string,"p_note_id": string }; Returns: string
                           },
"message_limit_reached":
{ Args: { "p_circle_id": string,"p_sender_key_hash": string }; Returns: string
                           },
"my_sent_messages":
{ Args: { "p_delete_tokens": (string)[] }; Returns: {
              "created_at": string,"delete_token": string,"email_asked": boolean,"opened_at": string,"reply_body": string,"reply_duration_ms": number,"reply_kind": string,"thanked_at": string
            }[]
                           },
"my_session_backers":
{ Args: { "p_session_id": string }; Returns: (string)[]
                           },
"new_share_token":
{ Args: { "p_circle_id": string }; Returns: string
                           },
"not_today":
{ Args: { "p_not_today"?: boolean,"p_session_id": string }; Returns: undefined
                           },
"nudge_sent":
{ Args: { "p_local_day": string,"p_subscription_id": string }; Returns: undefined
                           },
"opened_email_ready":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"opened_email_sent":
{ Args: { "p_note_id": string }; Returns: undefined
                           },
"opened_emails_due":
{ Args: { "p_now"?: string }; Returns: {
              "athlete_name": string,"email": string,"goal": string,"note_id": string,"opened_at": string,"reply_body": string,"reply_kind": string,"session_day": string,"session_kind": string,"share_token": string,"stop_token": string,"thanked": boolean
            }[]
                           },
"photos_purged":
{ Args: { "p_paths": (string)[] }; Returns: undefined
                           },
"photos_to_purge":
{ Args: { "p_limit"?: number }; Returns: {
              "path": string
            }[]
                           },
"post_session":
{ Args: { "p_line"?: string,"p_photo_path"?: string,"p_session_id": string }; Returns: (string)[]
                           },
"prepare_day":
{ Args: { "p_circle_id": string,"p_day": string }; Returns: undefined
                           },
"prepare_day_internal":
{ Args: { "p_circle_id": string,"p_day": string }; Returns: undefined
                           },
"push_subscription_gone":
{ Args: { "p_subscription_id": string }; Returns: undefined
                           },
"pushes_due":
{ Args: { "p_now"?: string }; Returns: {
              "auth": string,"came_back": string,"circle_id": string,"endpoint": string,"goal": string,"kind": string,"local_day": string,"names": (string)[],"names_only": boolean,"p256dh": string,"subscription_id": string,"teaser": string,"title": string,"word": string
            }[]
                           },
"record_circle_source":
{ Args: { "p_circle_id": string,"p_from_token"?: string,"p_source": string }; Returns: undefined
                           },
"release_note":
{ Args: { "p_note_id": string }; Returns: undefined
                           },
"reminder_sent":
{ Args: { "p_local_day": string,"p_subscription_id": string }; Returns: undefined
                           },
"reminders_due":
{ Args: { "p_now"?: string }; Returns: {
              "auth": string,"circle_id": string,"endpoint": string,"goal": string,"local_day": string,"p256dh": string,"subscription_id": string,"word": string
            }[]
                           },
"remove_my_message":
{ Args: { "p_delete_token": string }; Returns: boolean
                           },
"remove_note":
{ Args: { "p_note_id": string }; Returns: undefined
                           },
"remove_post":
{ Args: { "p_session_id": string }; Returns: undefined
                           },
"remove_reply":
{ Args: { "p_note_id": string }; Returns: undefined
                           },
"remove_sender":
{ Args: { "p_note_id": string }; Returns: number
                           },
"remove_session":
{ Args: { "p_session_id": string }; Returns: undefined
                           },
"reply_audio_for_sender":
{ Args: { "p_delete_token": string }; Returns: string
                           },
"reply_to_note":
{ Args: { "p_audio_path"?: string,"p_body"?: string,"p_duration_ms"?: number,"p_note_id": string }; Returns: undefined
                           },
"save_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string,"p_time_zone": string }; Returns: undefined
                           },
"screen_text":
{ Args: { "p_text": string }; Returns: string
                           },
"sender_of":
{ Args: { "n": Omit<Database["public"]['Tables']["notes"]['Row'], Database["public"]['Tables']["notes"]['ComputedFields']> }; Returns: string
                           },
"session_backers":
{ Args: { "p_session_id": string }; Returns: (string)[]
                           },
"set_circle_words":
{ Args: { "p_circle_id": string,"p_show_titles": boolean,"p_sport": string,"p_words": Json }; Returns: Json
                           },
"set_push_prefs":
{ Args: { "p_endpoint": string,"p_hour": number,"p_names_only": boolean }; Returns: undefined
                           },
"set_session":
{ Args: { "p_circle_id": string,"p_day": string,"p_kind": string,"p_minutes": number }; Returns: string
                           },
"set_usual_week":
{ Args: { "p_circle_id": string,"p_from": string,"p_week": Json }; Returns: number
                           },
"stop_opened_emails":
{ Args: { "p_stop_token": string }; Returns: boolean
                           },
"submit_message":
{ Args: { "p_audio_path"?: string,"p_body"?: string,"p_duration_ms"?: number,"p_sender_key": string,"p_sender_name": string,"p_session_id"?: string,"p_token": string }; Returns: {
              "delete_token": string,"id": string
            }[]
                           },
"submit_note":
{ Args: { "p_audio_path": string,"p_duration_ms": number,"p_sender_name": string,"p_session_id"?: string,"p_token": string }; Returns: string
                           },
"thank_note":
{ Args: { "p_note_id": string,"p_thanked"?: boolean }; Returns: string
                           },
"unblock_sender":
{ Args: { "p_blocked_id": string }; Returns: undefined
                           },
"valid_session_words":
{ Args: { "p_words": Json }; Returns: boolean
                           },
"vapid_public_key":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"vote_roadmap":
{ Args: { "p_item": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
