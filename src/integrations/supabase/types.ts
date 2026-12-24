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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      app_versions: {
        Row: {
          created_at: string
          id: string
          latest_version: string
          min_version: string
          platform: string
          store_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          latest_version: string
          min_version: string
          platform: string
          store_url?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          latest_version?: string
          min_version?: string
          platform?: string
          store_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      attendance_log: {
        Row: {
          changed_at: string
          changed_by: string
          id: string
          new_status: Database["public"]["Enums"]["ticket_status"]
          notes: string | null
          previous_status: Database["public"]["Enums"]["ticket_status"] | null
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by: string
          id?: string
          new_status: Database["public"]["Enums"]["ticket_status"]
          notes?: string | null
          previous_status?: Database["public"]["Enums"]["ticket_status"] | null
          ticket_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string
          id?: string
          new_status?: Database["public"]["Enums"]["ticket_status"]
          notes?: string | null
          previous_status?: Database["public"]["Enums"]["ticket_status"] | null
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_log_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type: string
          id?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      canteen_api_log: {
        Row: {
          action: string
          created_at: string
          id: string
          message: string | null
          ok: boolean
          student_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          message?: string | null
          ok?: boolean
          student_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          message?: string | null
          ok?: boolean
          student_id?: string | null
        }
        Relationships: []
      }
      cantina_menu_cache: {
        Row: {
          fetched_at: string
          id: number
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          fetched_at?: string
          id?: number
          payload: NonNullable<Json>
        }
        Update: {
          fetched_at?: string
          id?: number
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      class_participation_rules: {
        Row: {
          class_id: string
          created_at: string
          enforcement_mode: string
          id: string
          max_hours: number | null
          notes: string | null
          required_value: number
          requirement_type: string
          session_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          created_at?: string
          enforcement_mode?: string
          id?: string
          max_hours?: number | null
          notes?: string | null
          required_value: number
          requirement_type?: string
          session_id: string
          updated_at?: string
        }
        Update: {
          class_id?: string
          created_at?: string
          enforcement_mode?: string
          id?: string
          max_hours?: number | null
          notes?: string | null
          required_value?: number
          requirement_type?: string
          session_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_participation_rules_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_participation_rules_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "program_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      class_schedules: {
        Row: {
          academic_year: string
          class_id: string
          created_at: string
          id: string
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          class_id: string
          created_at?: string
          id?: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          academic_year?: string
          class_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_schedules_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          academic_year: string
          created_at: string
          display_name: string
          grade_number: number
          homeroom_teacher_id: string | null
          id: string
          is_active: boolean
          section: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          created_at?: string
          display_name: string
          grade_number: number
          homeroom_teacher_id?: string | null
          id?: string
          is_active?: boolean
          section?: string | null
          updated_at?: string
        }
        Update: {
          academic_year?: string
          created_at?: string
          display_name?: string
          grade_number?: number
          homeroom_teacher_id?: string | null
          id?: string
          is_active?: boolean
          section?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "classes_homeroom_teacher_id_fkey"
            columns: ["homeroom_teacher_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      club_attendance: {
        Row: {
          checkin_at: string | null
          created_at: string
          id: string
          marked_by: string | null
          meeting_id: string
          notes: string | null
          status: Database["public"]["Enums"]["club_attendance_status"]
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checkin_at?: string | null
          created_at?: string
          id?: string
          marked_by?: string | null
          meeting_id: string
          notes?: string | null
          status?: Database["public"]["Enums"]["club_attendance_status"]
          student_id: string
          updated_at?: string
        }
        Update: {
          checkin_at?: string | null
          created_at?: string
          id?: string
          marked_by?: string | null
          meeting_id?: string
          notes?: string | null
          status?: Database["public"]["Enums"]["club_attendance_status"]
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_attendance_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "club_meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      club_coordinators: {
        Row: {
          assigned_by: string
          club_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by: string
          club_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          assigned_by?: string
          club_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_coordinators_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      club_departments: {
        Row: {
          club_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_departments_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      club_enrollment_answers: {
        Row: {
          created_at: string
          enrollment_id: string
          id: string
          question_id: string
          value: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enrollment_id: string
          id?: string
          question_id: string
          value?: Json | null
        }
        Update: {
          created_at?: string
          enrollment_id?: string
          id?: string
          question_id?: string
          value?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "club_enrollment_answers_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "club_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_enrollment_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "club_form_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      club_enrollments: {
        Row: {
          club_id: string
          created_at: string
          department_id: string | null
          enrolled_at: string
          id: string
          status: Database["public"]["Enums"]["club_enrollment_status"]
          student_id: string
          updated_at: string
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          department_id?: string | null
          enrolled_at?: string
          id?: string
          status?: Database["public"]["Enums"]["club_enrollment_status"]
          student_id: string
          updated_at?: string
          withdrawn_at?: string | null
        }
        Update: {
          club_id?: string
          created_at?: string
          department_id?: string | null
          enrolled_at?: string
          id?: string
          status?: Database["public"]["Enums"]["club_enrollment_status"]
          student_id?: string
          updated_at?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "club_enrollments_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_enrollments_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "club_departments"
            referencedColumns: ["id"]
          },
        ]
      }
      club_form_questions: {
        Row: {
          club_id: string
          created_at: string
          id: string
          is_phone: boolean
          options: Json | null
          position: number
          question_type: Database["public"]["Enums"]["feedback_question_type"]
          required: boolean
          scale_max: number | null
          scale_max_label: string | null
          scale_min: number | null
          scale_min_label: string | null
          text: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          id?: string
          is_phone?: boolean
          options?: Json | null
          position?: number
          question_type: Database["public"]["Enums"]["feedback_question_type"]
          required?: boolean
          scale_max?: number | null
          scale_max_label?: string | null
          scale_min?: number | null
          scale_min_label?: string | null
          text: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          id?: string
          is_phone?: boolean
          options?: Json | null
          position?: number
          question_type?: Database["public"]["Enums"]["feedback_question_type"]
          required?: boolean
          scale_max?: number | null
          scale_max_label?: string | null
          scale_min?: number | null
          scale_min_label?: string | null
          text?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_form_questions_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      club_meetings: {
        Row: {
          club_id: string
          created_at: string
          created_by: string
          date: string
          end_time: string
          id: string
          location: string | null
          notes: string | null
          qr_code_data: string
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          club_id: string
          created_at?: string
          created_by: string
          date: string
          end_time: string
          id?: string
          location?: string | null
          notes?: string | null
          qr_code_data?: string
          start_time: string
          updated_at?: string
        }
        Update: {
          club_id?: string
          created_at?: string
          created_by?: string
          date?: string
          end_time?: string
          id?: string
          location?: string | null
          notes?: string | null
          qr_code_data?: string
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_meetings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      club_student_assistants: {
        Row: {
          assigned_by: string
          club_id: string
          created_at: string
          id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by: string
          club_id: string
          created_at?: string
          id?: string
          student_id: string
        }
        Update: {
          assigned_by?: string
          club_id?: string
          created_at?: string
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "club_student_assistants_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "clubs"
            referencedColumns: ["id"]
          },
        ]
      }
      clubs: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          eligible_classes: string[] | null
          eligible_grades: number[] | null
          enrollment_close_at: string | null
          enrollment_open_at: string | null
          frequency_label: string | null
          id: string
          is_cse: boolean
          location: string | null
          max_capacity: number | null
          max_per_class: number | null
          name: string
          session_id: string | null
          status: Database["public"]["Enums"]["club_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          eligible_classes?: string[] | null
          eligible_grades?: number[] | null
          enrollment_close_at?: string | null
          enrollment_open_at?: string | null
          frequency_label?: string | null
          id?: string
          is_cse?: boolean
          location?: string | null
          max_capacity?: number | null
          max_per_class?: number | null
          name: string
          session_id?: string | null
          status?: Database["public"]["Enums"]["club_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          eligible_classes?: string[] | null
          eligible_grades?: number[] | null
          enrollment_close_at?: string | null
          enrollment_open_at?: string | null
          frequency_label?: string | null
          id?: string
          is_cse?: boolean
          location?: string | null
          max_capacity?: number | null
          max_per_class?: number | null
          name?: string
          session_id?: string | null
          status?: Database["public"]["Enums"]["club_status"]
          updated_at?: string
        }
        Relationships: []
      }
      competition_awards: {
        Row: {
          academic_year: string
          competition_id: string
          created_at: string
          id: string
          prize: Database["public"]["Enums"]["competition_prize"]
          stage: Database["public"]["Enums"]["competition_stage"]
          student_id: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          competition_id: string
          created_at?: string
          id?: string
          prize: Database["public"]["Enums"]["competition_prize"]
          stage: Database["public"]["Enums"]["competition_stage"]
          student_id: string
          teacher_id?: string
        }
        Update: {
          academic_year?: string
          competition_id?: string
          created_at?: string
          id?: string
          prize?: Database["public"]["Enums"]["competition_prize"]
          stage?: Database["public"]["Enums"]["competition_stage"]
          student_id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "competition_awards_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competition_awards_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      competitions: {
        Row: {
          category: Database["public"]["Enums"]["competition_category"] | null
          created_at: string
          department: Database["public"]["Enums"]["competition_department"]
          id: string
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["competition_category"] | null
          created_at?: string
          department: Database["public"]["Enums"]["competition_department"]
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          category?: Database["public"]["Enums"]["competition_category"] | null
          created_at?: string
          department?: Database["public"]["Enums"]["competition_department"]
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      coordinator_assignments: {
        Row: {
          created_at: string
          event_id: string
          id: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          teacher_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coordinator_assignments_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coordinator_assignments_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      duty_schedule: {
        Row: {
          id: string
          position: number
          shift: string
          teacher_id: string | null
          updated_at: string
          week_slot: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          position: number
          shift: string
          teacher_id?: string | null
          updated_at?: string
          week_slot: string
          weekday: number
        }
        Update: {
          id?: string
          position?: number
          shift?: string
          teacher_id?: string | null
          updated_at?: string
          week_slot?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "duty_schedule_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      duty_settings: {
        Row: {
          anchor_monday: string
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anchor_monday?: string
          id?: boolean
          updated_at?: string
        }
        Update: {
          anchor_monday?: string
          id?: boolean
          updated_at?: string
        }
        Relationships: []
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
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      event_files: {
        Row: {
          description: string | null
          event_id: string
          file_category: Database["public"]["Enums"]["file_category"]
          file_name: string
          file_type: string | null
          id: string
          is_required: boolean
          notes: string | null
          storage_path: string
          title: string
          uploaded_at: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          event_id: string
          file_category: Database["public"]["Enums"]["file_category"]
          file_name: string
          file_type?: string | null
          id?: string
          is_required?: boolean
          notes?: string | null
          storage_path: string
          title: string
          uploaded_at?: string
          uploaded_by: string
        }
        Update: {
          description?: string | null
          event_id?: string
          file_category?: Database["public"]["Enums"]["file_category"]
          file_name?: string
          file_type?: string | null
          id?: string
          is_required?: boolean
          notes?: string | null
          storage_path?: string
          title?: string
          uploaded_at?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_files_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_student_assistants: {
        Row: {
          assigned_by: string
          created_at: string
          event_id: string
          id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by: string
          created_at?: string
          event_id: string
          id?: string
          student_id: string
        }
        Update: {
          assigned_by?: string
          created_at?: string
          event_id?: string
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_student_assistants_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_student_assistants_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          booking_close_at: string | null
          booking_open_at: string | null
          computed_duration_display: string | null
          coordinator_added_classes: string[]
          counted_duration_hours: number
          created_at: string
          created_by: string | null
          date: string
          description: string | null
          eligible_classes: string[] | null
          eligible_grades: number[] | null
          end_time: string
          id: string
          is_cse: boolean
          is_public: boolean
          location: string | null
          max_capacity: number
          max_per_class: number | null
          notes_for_teachers: string | null
          published: boolean
          room_details: string | null
          room_id: string | null
          session_id: string
          start_time: string
          status: Database["public"]["Enums"]["event_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_close_at?: string | null
          booking_open_at?: string | null
          computed_duration_display?: string | null
          coordinator_added_classes?: string[]
          counted_duration_hours: number
          created_at?: string
          created_by?: string | null
          date: string
          description?: string | null
          eligible_classes?: string[] | null
          eligible_grades?: number[] | null
          end_time: string
          id?: string
          is_cse?: boolean
          is_public?: boolean
          location?: string | null
          max_capacity: number
          max_per_class?: number | null
          notes_for_teachers?: string | null
          published?: boolean
          room_details?: string | null
          room_id?: string | null
          session_id: string
          start_time: string
          status?: Database["public"]["Enums"]["event_status"]
          title: string
          updated_at?: string
        }
        Update: {
          booking_close_at?: string | null
          booking_open_at?: string | null
          computed_duration_display?: string | null
          coordinator_added_classes?: string[]
          counted_duration_hours?: number
          created_at?: string
          created_by?: string | null
          date?: string
          description?: string | null
          eligible_classes?: string[] | null
          eligible_grades?: number[] | null
          end_time?: string
          id?: string
          is_cse?: boolean
          is_public?: boolean
          location?: string | null
          max_capacity?: number
          max_per_class?: number | null
          notes_for_teachers?: string | null
          published?: boolean
          room_details?: string | null
          room_id?: string | null
          session_id?: string
          start_time?: string
          status?: Database["public"]["Enums"]["event_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "vr_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "program_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      fcm_tokens: {
        Row: {
          created_at: string
          id: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          platform?: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      feedback_answers: {
        Row: {
          created_at: string
          id: string
          question_id: string
          response_id: string
          value: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          question_id: string
          response_id: string
          value?: Json | null
        }
        Update: {
          created_at?: string
          id?: string
          question_id?: string
          response_id?: string
          value?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "feedback_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "feedback_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_answers_response_id_fkey"
            columns: ["response_id"]
            isOneToOne: false
            referencedRelation: "feedback_responses"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_completions: {
        Row: {
          completed_at: string
          form_id: string
          id: string
          subject_teacher_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          form_id: string
          id?: string
          subject_teacher_id?: string | null
          user_id: string
        }
        Update: {
          completed_at?: string
          form_id?: string
          id?: string
          subject_teacher_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_completions_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "feedback_forms"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_forms: {
        Row: {
          anonymity: Database["public"]["Enums"]["feedback_anonymity"]
          audience: Database["public"]["Enums"]["feedback_audience"]
          closes_at: string | null
          created_at: string
          created_by: string
          description: string | null
          eligible_classes: string[] | null
          eligible_grades: number[] | null
          id: string
          is_cse: boolean
          opens_at: string | null
          session_id: string | null
          status: Database["public"]["Enums"]["feedback_form_status"]
          title: string
          type: Database["public"]["Enums"]["feedback_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anonymity?: Database["public"]["Enums"]["feedback_anonymity"]
          audience?: Database["public"]["Enums"]["feedback_audience"]
          closes_at?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          eligible_classes?: string[] | null
          eligible_grades?: number[] | null
          id?: string
          is_cse?: boolean
          opens_at?: string | null
          session_id?: string | null
          status?: Database["public"]["Enums"]["feedback_form_status"]
          title: string
          type?: Database["public"]["Enums"]["feedback_type"]
          updated_at?: string
        }
        Update: {
          anonymity?: Database["public"]["Enums"]["feedback_anonymity"]
          audience?: Database["public"]["Enums"]["feedback_audience"]
          closes_at?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          eligible_classes?: string[] | null
          eligible_grades?: number[] | null
          id?: string
          is_cse?: boolean
          opens_at?: string | null
          session_id?: string | null
          status?: Database["public"]["Enums"]["feedback_form_status"]
          title?: string
          type?: Database["public"]["Enums"]["feedback_type"]
          updated_at?: string
        }
        Relationships: []
      }
      feedback_questions: {
        Row: {
          created_at: string
          form_id: string
          id: string
          options: Json | null
          position: number
          question_type: Database["public"]["Enums"]["feedback_question_type"]
          required: boolean
          scale_max: number | null
          scale_max_label: string | null
          scale_min: number | null
          scale_min_label: string | null
          text: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          form_id: string
          id?: string
          options?: Json | null
          position?: number
          question_type: Database["public"]["Enums"]["feedback_question_type"]
          required?: boolean
          scale_max?: number | null
          scale_max_label?: string | null
          scale_min?: number | null
          scale_min_label?: string | null
          text: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          form_id?: string
          id?: string
          options?: Json | null
          position?: number
          question_type?: Database["public"]["Enums"]["feedback_question_type"]
          required?: boolean
          scale_max?: number | null
          scale_max_label?: string | null
          scale_min?: number | null
          scale_min_label?: string | null
          text?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_questions_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "feedback_forms"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_responses: {
        Row: {
          class_id: string | null
          form_id: string
          id: string
          is_identified: boolean
          respondent_id: string | null
          subject_teacher_id: string | null
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          class_id?: string | null
          form_id: string
          id?: string
          is_identified?: boolean
          respondent_id?: string | null
          subject_teacher_id?: string | null
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          class_id?: string | null
          form_id?: string
          id?: string
          is_identified?: boolean
          respondent_id?: string | null
          subject_teacher_id?: string | null
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_responses_form_id_fkey"
            columns: ["form_id"]
            isOneToOne: false
            referencedRelation: "feedback_forms"
            referencedColumns: ["id"]
          },
        ]
      }
      form_submissions: {
        Row: {
          admin_notes: string | null
          event_id: string
          file_name: string
          file_type: string | null
          form_title: string
          id: string
          related_template_id: string | null
          status: Database["public"]["Enums"]["form_submission_status"]
          storage_path: string
          student_id: string
          uploaded_at: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          event_id: string
          file_name: string
          file_type?: string | null
          form_title: string
          id?: string
          related_template_id?: string | null
          status?: Database["public"]["Enums"]["form_submission_status"]
          storage_path: string
          student_id: string
          uploaded_at?: string
          uploaded_by: string
        }
        Update: {
          admin_notes?: string | null
          event_id?: string
          file_name?: string
          file_type?: string | null
          form_title?: string
          id?: string
          related_template_id?: string | null
          status?: Database["public"]["Enums"]["form_submission_status"]
          storage_path?: string
          student_id?: string
          uploaded_at?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_submissions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_submissions_related_template_id_fkey"
            columns: ["related_template_id"]
            isOneToOne: false
            referencedRelation: "event_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      import_batches: {
        Row: {
          error_count: number
          file_name: string
          id: string
          imported_at: string
          imported_by: string
          row_count: number
          status: Database["public"]["Enums"]["import_batch_status"]
          success_count: number
          summary_json: Json | null
        }
        ComputedFields: never
        Insert: {
          error_count?: number
          file_name: string
          id?: string
          imported_at?: string
          imported_by: string
          row_count?: number
          status?: Database["public"]["Enums"]["import_batch_status"]
          success_count?: number
          summary_json?: Json | null
        }
        Update: {
          error_count?: number
          file_name?: string
          id?: string
          imported_at?: string
          imported_by?: string
          row_count?: number
          status?: Database["public"]["Enums"]["import_batch_status"]
          success_count?: number
          summary_json?: Json | null
        }
        Relationships: []
      }
      module_access: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          module_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          module_key: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          module_key?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          is_read: boolean
          related_event_id: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          is_read?: boolean
          related_event_id?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_read?: boolean
          related_event_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_related_event_id_fkey"
            columns: ["related_event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      portfolio_assignments: {
        Row: {
          academic_year: string | null
          allow_files: boolean
          allow_text: boolean
          archived: boolean
          class_id: string | null
          created_at: string
          description: string | null
          due_date: string | null
          id: string
          teacher_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year?: string | null
          allow_files?: boolean
          allow_text?: boolean
          archived?: boolean
          class_id?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          teacher_id: string
          title: string
          updated_at?: string
        }
        Update: {
          academic_year?: string | null
          allow_files?: boolean
          allow_text?: boolean
          archived?: boolean
          class_id?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          teacher_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_assignments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      portfolio_board_picks: {
        Row: {
          academic_year: string | null
          attach_to_portfolio: boolean
          class_id: string
          created_at: string
          id: string
          lesson: string | null
          mode: Database["public"]["Enums"]["portfolio_board_pick_mode"]
          note: string | null
          picked_on: string
          score: number | null
          student_id: string
          teacher_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year?: string | null
          attach_to_portfolio?: boolean
          class_id: string
          created_at?: string
          id?: string
          lesson?: string | null
          mode?: Database["public"]["Enums"]["portfolio_board_pick_mode"]
          note?: string | null
          picked_on?: string
          score?: number | null
          student_id: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          academic_year?: string | null
          attach_to_portfolio?: boolean
          class_id?: string
          created_at?: string
          id?: string
          lesson?: string | null
          mode?: Database["public"]["Enums"]["portfolio_board_pick_mode"]
          note?: string | null
          picked_on?: string
          score?: number | null
          student_id?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_board_picks_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portfolio_board_picks_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portfolio_board_picks_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portfolio_competition_signups: {
        Row: {
          attach_to_portfolio: boolean
          award: string | null
          competition_id: string
          created_at: string
          diploma_name: string | null
          diploma_path: string | null
          id: string
          notes: string | null
          project_name: string | null
          project_path: string | null
          result: string | null
          score: number | null
          status: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attach_to_portfolio?: boolean
          award?: string | null
          competition_id: string
          created_at?: string
          diploma_name?: string | null
          diploma_path?: string | null
          id?: string
          notes?: string | null
          project_name?: string | null
          project_path?: string | null
          result?: string | null
          score?: number | null
          status?: string
          student_id: string
          updated_at?: string
        }
        Update: {
          attach_to_portfolio?: boolean
          award?: string | null
          competition_id?: string
          created_at?: string
          diploma_name?: string | null
          diploma_path?: string | null
          id?: string
          notes?: string | null
          project_name?: string | null
          project_path?: string | null
          result?: string | null
          score?: number | null
          status?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_competition_signups_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "portfolio_competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      portfolio_competitions: {
        Row: {
          academic_year: string | null
          class_ids: string[]
          created_at: string
          description: string | null
          difficulty: string
          event_date: string | null
          id: string
          location: string | null
          regulation_url: string | null
          seats: number | null
          signup_deadline: string | null
          status: string
          teacher_id: string
          team_mode: string
          title: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year?: string | null
          class_ids?: string[]
          created_at?: string
          description?: string | null
          difficulty?: string
          event_date?: string | null
          id?: string
          location?: string | null
          regulation_url?: string | null
          seats?: number | null
          signup_deadline?: string | null
          status?: string
          teacher_id: string
          team_mode?: string
          title: string
          type?: string
          updated_at?: string
        }
        Update: {
          academic_year?: string | null
          class_ids?: string[]
          created_at?: string
          description?: string | null
          difficulty?: string
          event_date?: string | null
          id?: string
          location?: string | null
          regulation_url?: string | null
          seats?: number | null
          signup_deadline?: string | null
          status?: string
          teacher_id?: string
          team_mode?: string
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      portfolio_documents: {
        Row: {
          academic_year: string | null
          category: string
          class_id: string | null
          created_at: string
          deadline: string | null
          description: string | null
          file_name: string | null
          file_path: string | null
          file_size: number | null
          id: string
          mime_type: string | null
          status: string
          teacher_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year?: string | null
          category?: string
          class_id?: string | null
          created_at?: string
          deadline?: string | null
          description?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          status?: string
          teacher_id: string
          title: string
          updated_at?: string
        }
        Update: {
          academic_year?: string | null
          category?: string
          class_id?: string | null
          created_at?: string
          deadline?: string | null
          description?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          status?: string
          teacher_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_documents_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      portfolio_involvement: {
        Row: {
          academic_year: string | null
          attach_to_portfolio: boolean
          created_at: string
          created_by: string
          description: string
          hours: number | null
          id: string
          occurred_on: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["portfolio_involvement_status"]
          student_id: string
          teacher_id: string
          teacher_note: string | null
          type: Database["public"]["Enums"]["portfolio_involvement_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year?: string | null
          attach_to_portfolio?: boolean
          created_at?: string
          created_by: string
          description: string
          hours?: number | null
          id?: string
          occurred_on?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["portfolio_involvement_status"]
          student_id: string
          teacher_id: string
          teacher_note?: string | null
          type: Database["public"]["Enums"]["portfolio_involvement_type"]
          updated_at?: string
        }
        Update: {
          academic_year?: string | null
          attach_to_portfolio?: boolean
          created_at?: string
          created_by?: string
          description?: string
          hours?: number | null
          id?: string
          occurred_on?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["portfolio_involvement_status"]
          student_id?: string
          teacher_id?: string
          teacher_note?: string | null
          type?: Database["public"]["Enums"]["portfolio_involvement_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_involvement_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portfolio_involvement_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portfolio_items: {
        Row: {
          academic_year: string | null
          created_at: string
          description: string | null
          file_name: string | null
          file_path: string | null
          file_size: number | null
          id: string
          mime_type: string | null
          pinned: boolean
          source: string
          source_id: string | null
          student_id: string
          teacher_id: string
          title: string
          updated_at: string
          visible_to_student: boolean
        }
        ComputedFields: never
        Insert: {
          academic_year?: string | null
          created_at?: string
          description?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          pinned?: boolean
          source?: string
          source_id?: string | null
          student_id: string
          teacher_id: string
          title: string
          updated_at?: string
          visible_to_student?: boolean
        }
        Update: {
          academic_year?: string | null
          created_at?: string
          description?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          pinned?: boolean
          source?: string
          source_id?: string | null
          student_id?: string
          teacher_id?: string
          title?: string
          updated_at?: string
          visible_to_student?: boolean
        }
        Relationships: []
      }
      portfolio_journal: {
        Row: {
          academic_year: string | null
          class_id: string | null
          created_at: string
          date: string
          description: string | null
          id: string
          next_steps: string | null
          notes: string | null
          relevant_for_annual_report: boolean
          results: string | null
          student_ids: string[]
          teacher_id: string
          title: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year?: string | null
          class_id?: string | null
          created_at?: string
          date?: string
          description?: string | null
          id?: string
          next_steps?: string | null
          notes?: string | null
          relevant_for_annual_report?: boolean
          results?: string | null
          student_ids?: string[]
          teacher_id: string
          title: string
          type?: string
          updated_at?: string
        }
        Update: {
          academic_year?: string | null
          class_id?: string | null
          created_at?: string
          date?: string
          description?: string | null
          id?: string
          next_steps?: string | null
          notes?: string | null
          relevant_for_annual_report?: boolean
          results?: string | null
          student_ids?: string[]
          teacher_id?: string
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_journal_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      portfolio_student_diplomas: {
        Row: {
          academic_year: string | null
          award: string | null
          contest: string
          created_at: string
          date: string | null
          description: string | null
          file_name: string | null
          file_path: string | null
          file_size: number | null
          id: string
          mime_type: string | null
          student_id: string
          teacher_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year?: string | null
          award?: string | null
          contest: string
          created_at?: string
          date?: string | null
          description?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          student_id: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          academic_year?: string | null
          award?: string | null
          contest?: string
          created_at?: string
          date?: string | null
          description?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          student_id?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      portfolio_student_notes: {
        Row: {
          created_at: string
          id: string
          note: string
          student_id: string
          teacher_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          note: string
          student_id: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string
          student_id?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      portfolio_submission_files: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          mime_type: string | null
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          submission_id: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_submission_files_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "portfolio_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      portfolio_submissions: {
        Row: {
          assignment_id: string
          created_at: string
          id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          student_id: string
          submitted_at: string
          teacher_feedback: string | null
          text_content: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          created_at?: string
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_id: string
          submitted_at?: string
          teacher_feedback?: string | null
          text_content?: string | null
          updated_at?: string
        }
        Update: {
          assignment_id?: string
          created_at?: string
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          student_id?: string
          submitted_at?: string
          teacher_feedback?: string | null
          text_content?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_submissions_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "portfolio_assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      portfolio_teacher_classes: {
        Row: {
          academic_year: string
          class_id: string
          created_at: string
          id: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          class_id: string
          created_at?: string
          id?: string
          teacher_id: string
        }
        Update: {
          academic_year?: string
          class_id?: string
          created_at?: string
          id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_teacher_classes_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      portfolio_teacher_items: {
        Row: {
          category: string
          created_at: string
          description: string | null
          file_name: string | null
          file_path: string | null
          file_size: number | null
          id: string
          mime_type: string | null
          pinned: boolean
          teacher_id: string
          title: string
          updated_at: string
          version: string | null
          year: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          pinned?: boolean
          teacher_id: string
          title: string
          updated_at?: string
          version?: string | null
          year?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          mime_type?: string | null
          pinned?: boolean
          teacher_id?: string
          title?: string
          updated_at?: string
          version?: string | null
          year?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string | null
          first_name: string
          id: string
          initials: string | null
          is_active: boolean
          last_name: string
          must_change_password: boolean
          student_identifier: string | null
          teaching_norm: number | null
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: never
          email?: string | null
          first_name: string
          id: string
          initials?: string | null
          is_active?: boolean
          last_name: string
          must_change_password?: boolean
          student_identifier?: string | null
          teaching_norm?: number | null
          updated_at?: string
          username: string
        }
        Update: {
          created_at?: string
          display_name?: never
          email?: string | null
          first_name?: string
          id?: string
          initials?: string | null
          is_active?: boolean
          last_name?: string
          must_change_password?: boolean
          student_identifier?: string | null
          teaching_norm?: number | null
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      program_sessions: {
        Row: {
          academic_year: string
          booking_close_at: string | null
          booking_open_at: string | null
          created_at: string
          end_date: string
          force_teacher_classes: boolean
          id: string
          min_participants: number | null
          name: string
          start_date: string
          status: Database["public"]["Enums"]["session_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          booking_close_at?: string | null
          booking_open_at?: string | null
          created_at?: string
          end_date: string
          force_teacher_classes?: boolean
          id?: string
          min_participants?: number | null
          name: string
          start_date: string
          status?: Database["public"]["Enums"]["session_status"]
          updated_at?: string
        }
        Update: {
          academic_year?: string
          booking_close_at?: string | null
          booking_open_at?: string | null
          created_at?: string
          end_date?: string
          force_teacher_classes?: boolean
          id?: string
          min_participants?: number | null
          name?: string
          start_date?: string
          status?: Database["public"]["Enums"]["session_status"]
          updated_at?: string
        }
        Relationships: []
      }
      public_reservations: {
        Row: {
          added_by_admin: string | null
          created_at: string
          event_id: string
          guest_email: string | null
          guest_name: string
          guest_phone: string | null
          id: string
          reservation_code: string
          status: string
        }
        ComputedFields: never
        Insert: {
          added_by_admin?: string | null
          created_at?: string
          event_id: string
          guest_email?: string | null
          guest_name: string
          guest_phone?: string | null
          id?: string
          reservation_code?: string
          status?: string
        }
        Update: {
          added_by_admin?: string | null
          created_at?: string
          event_id?: string
          guest_email?: string | null
          guest_name?: string
          guest_phone?: string | null
          id?: string
          reservation_code?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_reservations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      public_tickets: {
        Row: {
          attendee_name: string
          checkin_timestamp: string | null
          created_at: string
          id: string
          public_reservation_id: string
          qr_code_data: string
          status: string
        }
        ComputedFields: never
        Insert: {
          attendee_name: string
          checkin_timestamp?: string | null
          created_at?: string
          id?: string
          public_reservation_id: string
          qr_code_data?: string
          status?: string
        }
        Update: {
          attendee_name?: string
          checkin_timestamp?: string | null
          created_at?: string
          id?: string
          public_reservation_id?: string
          qr_code_data?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "public_tickets_public_reservation_id_fkey"
            columns: ["public_reservation_id"]
            isOneToOne: false
            referencedRelation: "public_reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth_key: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth_key: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth_key?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      reservations: {
        Row: {
          cancelled_at: string | null
          created_at: string
          event_id: string
          id: string
          reservation_code: string
          status: Database["public"]["Enums"]["reservation_status"]
          student_id: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          event_id: string
          id?: string
          reservation_code?: string
          status?: Database["public"]["Enums"]["reservation_status"]
          student_id: string
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          event_id?: string
          id?: string
          reservation_code?: string
          status?: Database["public"]["Enums"]["reservation_status"]
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_entries: {
        Row: {
          created_at: string
          day_of_week: number
          id: string
          period: number
          room: string | null
          schedule_id: string
          subject: string
          teacher_ids: string[]
          teacher_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_of_week: number
          id?: string
          period: number
          room?: string | null
          schedule_id: string
          subject: string
          teacher_ids?: string[]
          teacher_name?: string | null
        }
        Update: {
          created_at?: string
          day_of_week?: number
          id?: string
          period?: number
          room?: string | null
          schedule_id?: string
          subject?: string
          teacher_ids?: string[]
          teacher_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "schedule_entries_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "class_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      student_class_assignments: {
        Row: {
          academic_year: string
          class_id: string
          created_at: string
          id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          class_id: string
          created_at?: string
          id?: string
          student_id: string
        }
        Update: {
          academic_year?: string
          class_id?: string
          created_at?: string
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_class_assignments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_class_assignments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_qr_tokens: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          student_id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          student_id: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          student_id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      subjects: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          short_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          short_name?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          short_name?: string | null
          updated_at?: string
        }
        Relationships: []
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
      teacher_subjects: {
        Row: {
          created_at: string
          id: string
          subject_id: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          subject_id: string
          teacher_id: string
        }
        Update: {
          created_at?: string
          id?: string
          subject_id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_subjects_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets: {
        Row: {
          checkin_timestamp: string | null
          created_at: string
          id: string
          qr_code_data: string
          reservation_id: string
          status: Database["public"]["Enums"]["ticket_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checkin_timestamp?: string | null
          created_at?: string
          id?: string
          qr_code_data?: string
          reservation_id: string
          status?: Database["public"]["Enums"]["ticket_status"]
          updated_at?: string
        }
        Update: {
          checkin_timestamp?: string | null
          created_at?: string
          id?: string
          qr_code_data?: string
          reservation_id?: string
          status?: Database["public"]["Enums"]["ticket_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tickets_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: true
            referencedRelation: "reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_draft_allocations: {
        Row: {
          alternating: boolean
          created_at: string
          draft_class_id: string
          draft_id: string
          draft_teacher_id: string | null
          id: string
          is_group: boolean
          link_id: string | null
          origin: string
          subject: string
          teacher_state: string
          updated_at: string
          weekly_hours: number
        }
        ComputedFields: never
        Insert: {
          alternating?: boolean
          created_at?: string
          draft_class_id: string
          draft_id: string
          draft_teacher_id?: string | null
          id?: string
          is_group?: boolean
          link_id?: string | null
          origin?: string
          subject: string
          teacher_state?: string
          updated_at?: string
          weekly_hours: number
        }
        Update: {
          alternating?: boolean
          created_at?: string
          draft_class_id?: string
          draft_id?: string
          draft_teacher_id?: string | null
          id?: string
          is_group?: boolean
          link_id?: string | null
          origin?: string
          subject?: string
          teacher_state?: string
          updated_at?: string
          weekly_hours?: number
        }
        Relationships: [
          {
            foreignKeyName: "timetable_draft_allocations_class_fk"
            columns: ["draft_id", "draft_class_id"]
            isOneToOne: false
            referencedRelation: "timetable_draft_classes"
            referencedColumns: ["draft_id", "id"]
          },
          {
            foreignKeyName: "timetable_draft_allocations_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "timetable_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_draft_allocations_teacher_fk"
            columns: ["draft_id", "draft_teacher_id"]
            isOneToOne: false
            referencedRelation: "timetable_draft_teachers"
            referencedColumns: ["draft_id", "id"]
          },
        ]
      }
      timetable_draft_classes: {
        Row: {
          base_room_id: string | null
          class_id: string
          created_at: string
          draft_id: string
          id: string
          is_floating: boolean
          shift: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_room_id?: string | null
          class_id: string
          created_at?: string
          draft_id: string
          id?: string
          is_floating?: boolean
          shift?: number
          updated_at?: string
        }
        Update: {
          base_room_id?: string | null
          class_id?: string
          created_at?: string
          draft_id?: string
          id?: string
          is_floating?: boolean
          shift?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "timetable_draft_classes_base_room_fk"
            columns: ["draft_id", "base_room_id"]
            isOneToOne: false
            referencedRelation: "timetable_draft_rooms"
            referencedColumns: ["draft_id", "id"]
          },
          {
            foreignKeyName: "timetable_draft_classes_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_draft_classes_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "timetable_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_draft_results: {
        Row: {
          created_at: string
          draft_id: string
          id: string
          input_snapshot: NonNullable<Json>
          result: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          draft_id: string
          id?: string
          input_snapshot: NonNullable<Json>
          result: NonNullable<Json>
        }
        Update: {
          created_at?: string
          draft_id?: string
          id?: string
          input_snapshot?: NonNullable<Json>
          result?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "timetable_draft_results_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "timetable_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_draft_room_rule_rooms: {
        Row: {
          draft_id: string
          draft_room_id: string
          is_reserve: boolean
          rule_id: string
        }
        ComputedFields: never
        Insert: {
          draft_id: string
          draft_room_id: string
          is_reserve?: boolean
          rule_id: string
        }
        Update: {
          draft_id?: string
          draft_room_id?: string
          is_reserve?: boolean
          rule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "timetable_draft_room_rule_rooms_room_fk"
            columns: ["draft_id", "draft_room_id"]
            isOneToOne: false
            referencedRelation: "timetable_draft_rooms"
            referencedColumns: ["draft_id", "id"]
          },
          {
            foreignKeyName: "timetable_draft_room_rule_rooms_rule_fk"
            columns: ["draft_id", "rule_id"]
            isOneToOne: false
            referencedRelation: "timetable_draft_room_rules"
            referencedColumns: ["draft_id", "id"]
          },
        ]
      }
      timetable_draft_room_rules: {
        Row: {
          created_at: string
          draft_id: string
          id: string
          is_strict: boolean
          lesson_kind: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          draft_id: string
          id?: string
          is_strict?: boolean
          lesson_kind?: string
          subject: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          draft_id?: string
          id?: string
          is_strict?: boolean
          lesson_kind?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "timetable_draft_room_rules_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "timetable_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_draft_rooms: {
        Row: {
          allows_floating: boolean
          capacity: number | null
          created_at: string
          draft_id: string
          id: string
          max_simultaneous_classes: number
          name: string
          room_type: string
          source_room_id: string | null
          updated_at: string
          use_in_timetable: boolean
        }
        ComputedFields: never
        Insert: {
          allows_floating?: boolean
          capacity?: number | null
          created_at?: string
          draft_id: string
          id?: string
          max_simultaneous_classes?: number
          name: string
          room_type?: string
          source_room_id?: string | null
          updated_at?: string
          use_in_timetable?: boolean
        }
        Update: {
          allows_floating?: boolean
          capacity?: number | null
          created_at?: string
          draft_id?: string
          id?: string
          max_simultaneous_classes?: number
          name?: string
          room_type?: string
          source_room_id?: string | null
          updated_at?: string
          use_in_timetable?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "timetable_draft_rooms_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "timetable_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_draft_rooms_source_room_id_fkey"
            columns: ["source_room_id"]
            isOneToOne: false
            referencedRelation: "vr_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_draft_teachers: {
        Row: {
          available_days: number[]
          created_at: string
          draft_id: string
          first_period: number | null
          id: string
          last_period: number | null
          max_days: number | null
          placeholder_name: string | null
          teacher_id: string | null
          updated_at: string
          weekly_hours: number
        }
        ComputedFields: never
        Insert: {
          available_days?: number[]
          created_at?: string
          draft_id: string
          first_period?: number | null
          id?: string
          last_period?: number | null
          max_days?: number | null
          placeholder_name?: string | null
          teacher_id?: string | null
          updated_at?: string
          weekly_hours?: number
        }
        Update: {
          available_days?: number[]
          created_at?: string
          draft_id?: string
          first_period?: number | null
          id?: string
          last_period?: number | null
          max_days?: number | null
          placeholder_name?: string | null
          teacher_id?: string | null
          updated_at?: string
          weekly_hours?: number
        }
        Relationships: [
          {
            foreignKeyName: "timetable_draft_teachers_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "timetable_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_draft_teachers_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_drafts: {
        Row: {
          academic_year: string
          created_at: string
          created_by: string | null
          id: string
          name: string
          notes: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          academic_year: string
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          notes?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          academic_year?: string
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          notes?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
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
      volunteer_attendance: {
        Row: {
          checkin_at: string | null
          created_at: string
          day_id: string
          id: string
          marked_by: string | null
          notes: string | null
          status: Database["public"]["Enums"]["club_attendance_status"]
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checkin_at?: string | null
          created_at?: string
          day_id: string
          id?: string
          marked_by?: string | null
          notes?: string | null
          status?: Database["public"]["Enums"]["club_attendance_status"]
          student_id: string
          updated_at?: string
        }
        Update: {
          checkin_at?: string | null
          created_at?: string
          day_id?: string
          id?: string
          marked_by?: string | null
          notes?: string | null
          status?: Database["public"]["Enums"]["club_attendance_status"]
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "volunteer_attendance_day_id_fkey"
            columns: ["day_id"]
            isOneToOne: false
            referencedRelation: "volunteer_days"
            referencedColumns: ["id"]
          },
        ]
      }
      volunteer_coordinators: {
        Row: {
          assigned_by: string
          created_at: string
          id: string
          project_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by: string
          created_at?: string
          id?: string
          project_id: string
          user_id: string
        }
        Update: {
          assigned_by?: string
          created_at?: string
          id?: string
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "volunteer_coordinators_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "volunteer_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      volunteer_days: {
        Row: {
          created_at: string
          created_by: string
          date: string
          end_time: string
          id: string
          location: string | null
          notes: string | null
          project_id: string
          qr_code_data: string
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          date: string
          end_time: string
          id?: string
          location?: string | null
          notes?: string | null
          project_id: string
          qr_code_data?: string
          start_time: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          date?: string
          end_time?: string
          id?: string
          location?: string | null
          notes?: string | null
          project_id?: string
          qr_code_data?: string
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "volunteer_days_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "volunteer_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      volunteer_enrollment_answers: {
        Row: {
          created_at: string
          enrollment_id: string
          id: string
          question_id: string
          value: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enrollment_id: string
          id?: string
          question_id: string
          value?: Json | null
        }
        Update: {
          created_at?: string
          enrollment_id?: string
          id?: string
          question_id?: string
          value?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "volunteer_enrollment_answers_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "volunteer_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "volunteer_enrollment_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "volunteer_form_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      volunteer_enrollments: {
        Row: {
          created_at: string
          enrolled_at: string
          id: string
          project_id: string
          status: Database["public"]["Enums"]["club_enrollment_status"]
          student_id: string
          updated_at: string
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enrolled_at?: string
          id?: string
          project_id: string
          status?: Database["public"]["Enums"]["club_enrollment_status"]
          student_id: string
          updated_at?: string
          withdrawn_at?: string | null
        }
        Update: {
          created_at?: string
          enrolled_at?: string
          id?: string
          project_id?: string
          status?: Database["public"]["Enums"]["club_enrollment_status"]
          student_id?: string
          updated_at?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "volunteer_enrollments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "volunteer_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      volunteer_form_questions: {
        Row: {
          created_at: string
          id: string
          is_phone: boolean
          options: Json | null
          position: number
          project_id: string
          question_type: Database["public"]["Enums"]["feedback_question_type"]
          required: boolean
          scale_max: number | null
          scale_max_label: string | null
          scale_min: number | null
          scale_min_label: string | null
          text: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_phone?: boolean
          options?: Json | null
          position?: number
          project_id: string
          question_type: Database["public"]["Enums"]["feedback_question_type"]
          required?: boolean
          scale_max?: number | null
          scale_max_label?: string | null
          scale_min?: number | null
          scale_min_label?: string | null
          text: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_phone?: boolean
          options?: Json | null
          position?: number
          project_id?: string
          question_type?: Database["public"]["Enums"]["feedback_question_type"]
          required?: boolean
          scale_max?: number | null
          scale_max_label?: string | null
          scale_min?: number | null
          scale_min_label?: string | null
          text?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "volunteer_form_questions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "volunteer_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      volunteer_projects: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          eligible_classes: string[] | null
          eligible_grades: number[] | null
          end_date: string
          enrollment_close_at: string | null
          enrollment_open_at: string | null
          id: string
          is_cse: boolean
          is_private: boolean
          location: string | null
          max_capacity: number | null
          max_per_class: number | null
          name: string
          session_id: string | null
          start_date: string
          status: Database["public"]["Enums"]["volunteer_project_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          eligible_classes?: string[] | null
          eligible_grades?: number[] | null
          end_date: string
          enrollment_close_at?: string | null
          enrollment_open_at?: string | null
          id?: string
          is_cse?: boolean
          is_private?: boolean
          location?: string | null
          max_capacity?: number | null
          max_per_class?: number | null
          name: string
          session_id?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["volunteer_project_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          eligible_classes?: string[] | null
          eligible_grades?: number[] | null
          end_date?: string
          enrollment_close_at?: string | null
          enrollment_open_at?: string | null
          id?: string
          is_cse?: boolean
          is_private?: boolean
          location?: string | null
          max_capacity?: number | null
          max_per_class?: number | null
          name?: string
          session_id?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["volunteer_project_status"]
          updated_at?: string
        }
        Relationships: []
      }
      volunteer_student_assistants: {
        Row: {
          assigned_by: string
          created_at: string
          id: string
          project_id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by: string
          created_at?: string
          id?: string
          project_id: string
          student_id: string
        }
        Update: {
          assigned_by?: string
          created_at?: string
          id?: string
          project_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "volunteer_student_assistants_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "volunteer_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      vr_materials: {
        Row: {
          created_at: string
          id: string
          is_cncv: boolean
          media_type: string | null
          name: string
          preview_url: string | null
          size_label: string | null
          subject: string
          track_id: number | null
          track_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_cncv?: boolean
          media_type?: string | null
          name: string
          preview_url?: string | null
          size_label?: string | null
          subject: string
          track_id?: number | null
          track_url?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_cncv?: boolean
          media_type?: string | null
          name?: string
          preview_url?: string | null
          size_label?: string | null
          subject?: string
          track_id?: number | null
          track_url?: string | null
        }
        Relationships: []
      }
      vr_reservation_materials: {
        Row: {
          created_at: string
          id: string
          material_id: string
          reservation_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          material_id: string
          reservation_id: string
        }
        Update: {
          created_at?: string
          id?: string
          material_id?: string
          reservation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vr_reservation_materials_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "vr_materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vr_reservation_materials_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "vr_reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      vr_reservations: {
        Row: {
          class_id: string
          created_at: string
          date: string
          id: string
          notes: string | null
          prepared_at: string | null
          prepared_by: string | null
          room_id: string
          start_time: string
          status: string
          teacher_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          created_at?: string
          date: string
          id?: string
          notes?: string | null
          prepared_at?: string | null
          prepared_by?: string | null
          room_id: string
          start_time: string
          status?: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          class_id?: string
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          prepared_at?: string | null
          prepared_by?: string | null
          room_id?: string
          start_time?: string
          status?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vr_reservations_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vr_reservations_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "vr_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      vr_rooms: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      vr_volunteers: {
        Row: {
          assigned_by: string | null
          class_id: string
          created_at: string
          id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          class_id: string
          created_at?: string
          id?: string
          student_id: string
        }
        Update: {
          assigned_by?: string | null
          class_id?: string
          created_at?: string
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vr_volunteers_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vr_volunteers_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      assign_timetable_draft_placeholder: {
        Args: { p_placeholder_id: string; p_teacher_id: string }
        Returns: string
      }
      can_access_portfolio_file: {
        Args: { _path: string; _user_id: string }
        Returns: boolean
      }
      can_manage_club: {
        Args: { _club_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_volunteer: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      can_modify_ticket_attendance: {
        Args: { _ticket_id: string; _user_id: string }
        Returns: boolean
      }
      can_view_club_volunteer_member_profile: {
        Args: { _profile_id: string; _viewer: string }
        Returns: boolean
      }
      can_view_duty_schedule: { Args: { _uid: string }; Returns: boolean }
      can_view_internal_event: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      cancel_event_reservation: {
        Args: { _reservation_id: string }
        Returns: undefined
      }
      check_booking_eligibility: {
        Args: { _event_id: string; _student_id: string }
        Returns: Json
      }
      check_club_enrollment: {
        Args: { _club_id: string; _student_id: string }
        Returns: Json
      }
      check_feedback_submission: {
        Args: { _form_id: string; _teacher_id: string; _user_id: string }
        Returns: Json
      }
      check_volunteer_enrollment: {
        Args: { _project_id: string; _student_id: string }
        Returns: Json
      }
      create_timetable_draft: {
        Args: {
          p_academic_year: string
          p_classes: Json
          p_name: string
          p_rooms: Json
        }
        Returns: string
      }
      cse_can_read_feedback: { Args: { _form_id: string }; Returns: boolean }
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
      f_unaccent: { Args: { "": string }; Returns: string }
      get_assistant_event_student_ids: {
        Args: { _assistant_id: string }
        Returns: string[]
      }
      get_available_rooms: {
        Args: {
          _date: string
          _end: string
          _exclude_event_id?: string
          _start: string
        }
        Returns: {
          id: string
          name: string
        }[]
      }
      get_class_student_counts: {
        Args: { p_academic_year: string }
        Returns: {
          class_id: string
          student_count: number
        }[]
      }
      get_club_id_for_enrollment: {
        Args: { _enrollment_id: string }
        Returns: string
      }
      get_club_id_for_meeting: {
        Args: { _meeting_id: string }
        Returns: string
      }
      get_coordinator_conflicts: {
        Args: {
          _date: string
          _end: string
          _exclude_event_id?: string
          _start: string
          _teacher_id: string
        }
        Returns: {
          date: string
          end_time: string
          event_id: string
          start_time: string
          title: string
        }[]
      }
      get_event_coordinator_names: {
        Args: { _event_id: string }
        Returns: {
          first_name: string
          id: string
          is_creator: boolean
          last_name: string
        }[]
      }
      get_event_scan_roster: { Args: { _event_id: string }; Returns: Json }
      get_events_reserved_counts: {
        Args: { _event_ids: string[] }
        Returns: Json
      }
      get_feedback_teachers: {
        Args: Record<PropertyKey, never>
        Returns: {
          first_name: string
          id: string
          last_name: string
        }[]
      }
      get_form_id_for_question: {
        Args: { _question_id: string }
        Returns: string
      }
      get_form_id_for_response: {
        Args: { _response_id: string }
        Returns: string
      }
      get_my_tickets: { Args: Record<PropertyKey, never>; Returns: Json }
      get_profile_emails: {
        Args: { _user_ids: string[] }
        Returns: {
          email: string
          id: string
        }[]
      }
      get_project_id_for_day: { Args: { _day_id: string }; Returns: string }
      get_project_id_for_volunteer_enrollment: {
        Args: { _enrollment_id: string }
        Returns: string
      }
      get_response_meta: {
        Args: { _response_id: string }
        Returns: {
          form_id: string
          respondent_id: string
          subject_teacher_id: string
        }[]
      }
      get_student_progress: {
        Args: { _session_id: string; _student_id: string }
        Returns: Json
      }
      get_teacher_initials_map: {
        Args: Record<PropertyKey, never>
        Returns: {
          first_name: string
          initials: string
          last_name: string
        }[]
      }
      get_timetable_teacher_names: {
        Args: Record<PropertyKey, never>
        Returns: {
          first_name: string
          id: string
          last_name: string
        }[]
      }
      get_vr_reservation_teacher_names: {
        Args: { _ids: string[] }
        Returns: {
          first_name: string
          id: string
          last_name: string
        }[]
      }
      has_module_access: {
        Args: { _module_key: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      homeroom_can_enroll: {
        Args: { _actor: string; _event_id: string; _student: string }
        Returns: boolean
      }
      import_timetable_draft_allocations: {
        Args: { p_draft_id: string; p_replace?: boolean; p_rows: Json }
        Returns: number
      }
      is_assistant_for_event: {
        Args: { _event_id: string; _student_id: string }
        Returns: boolean
      }
      is_assistant_for_public_reservation: {
        Args: { _public_reservation_id: string; _student_id: string }
        Returns: boolean
      }
      is_assistant_for_reservation_event: {
        Args: { _reservation_id: string; _student_id: string }
        Returns: boolean
      }
      is_club_coordinator: {
        Args: { _club_id: string; _user_id: string }
        Returns: boolean
      }
      is_club_creator: {
        Args: { _club_id: string; _user_id: string }
        Returns: boolean
      }
      is_club_enrolled: {
        Args: { _club_id: string; _user_id: string }
        Returns: boolean
      }
      is_club_student_assistant: {
        Args: { _club_id: string; _user_id: string }
        Returns: boolean
      }
      is_coordinator_for_event: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      is_event_creator: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      is_feedback_creator: {
        Args: { _form_id: string; _user_id: string }
        Returns: boolean
      }
      is_feedback_subject_teacher: {
        Args: { _response_id: string; _user_id: string }
        Returns: boolean
      }
      is_portfolio_assignment_teacher: {
        Args: { _assignment_id: string; _user_id: string }
        Returns: boolean
      }
      is_portfolio_assignment_visible_to_student: {
        Args: { _assignment_id: string; _user_id: string }
        Returns: boolean
      }
      is_portfolio_submission_student: {
        Args: { _submission_id: string; _user_id: string }
        Returns: boolean
      }
      is_portfolio_submission_teacher: {
        Args: { _submission_id: string; _user_id: string }
        Returns: boolean
      }
      is_student_eligible_for_form: {
        Args: { _form_id: string; _user_id: string }
        Returns: boolean
      }
      is_teacher_for_student: {
        Args: { _student_id: string; _teacher_id: string }
        Returns: boolean
      }
      is_volunteer_coordinator: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      is_volunteer_creator: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      is_volunteer_enrolled: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      is_volunteer_student_assistant: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      is_vr_reservation_owner: {
        Args: { _reservation_id: string; _user_id: string }
        Returns: boolean
      }
      is_vr_volunteer: { Args: { _user_id: string }; Returns: boolean }
      issue_student_qr: { Args: Record<PropertyKey, never>; Returns: Json }
      leave_event_coordination: {
        Args: { _event_id: string; _reason?: string }
        Returns: string
      }
      link_timetable_draft_allocations: {
        Args: { p_draft_id: string; p_ids: string[] }
        Returns: string
      }
      list_enrollable_events_for_student: {
        Args: { _session_id: string; _student_id: string }
        Returns: {
          counted_duration_hours: number
          date: string
          end_time: string
          free_seats: number
          id: string
          location: string
          start_time: string
          title: string
        }[]
      }
      list_student_events: {
        Args: Record<PropertyKey, never>
        Returns: {
          booking_close_at: string | null
          booking_open_at: string | null
          computed_duration_display: string | null
          coordinator_added_classes: string[]
          counted_duration_hours: number
          created_at: string
          created_by: string | null
          date: string
          description: string | null
          eligible_classes: string[] | null
          eligible_grades: number[] | null
          end_time: string
          id: string
          is_cse: boolean
          is_public: boolean
          location: string | null
          max_capacity: number
          max_per_class: number | null
          notes_for_teachers: string | null
          published: boolean
          room_details: string | null
          room_id: string | null
          session_id: string
          start_time: string
          status: Database["public"]["Enums"]["event_status"]
          title: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "events"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      lookup_public_reservation: { Args: { p_code: string }; Returns: Json }
      manually_enroll_event_student: {
        Args: { _event_id: string; _student_id: string }
        Returns: Json
      }
      mark_club_attendance_by_qr: {
        Args: { _meeting_id: string; _student_qr: string }
        Returns: Json
      }
      mark_volunteer_attendance_by_qr: {
        Args: { _day_id: string; _student_qr: string }
        Returns: Json
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      parse_student_qr: { Args: { _qr: string }; Returns: string }
      qr_auto_status: {
        Args: { _date: string; _start_time: string }
        Returns: Database["public"]["Enums"]["club_attendance_status"]
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      replace_timetable_draft_allocations: {
        Args: { p_draft_id: string; p_rows: Json }
        Returns: number
      }
      resolve_student_badge_public: { Args: { _qr: string }; Returns: Json }
      resolve_student_qr: { Args: { _qr: string }; Returns: Json }
      save_current_timetable_changes: {
        Args: { p_changes: Json }
        Returns: number
      }
      save_timetable_draft_room_rule: {
        Args: {
          p_draft_id: string
          p_is_strict: boolean
          p_lesson_kind: string
          p_reserve_room_ids: string[]
          p_room_ids: string[]
          p_rule_id: string
          p_subject: string
        }
        Returns: string
      }
      scan_event_ticket: {
        Args: { _event_id: string; _qr: string }
        Returns: Json
      }
      search_event_participants: {
        Args: { _event_id: string; _q: string }
        Returns: {
          is_public: boolean
          name: string
          status: Database["public"]["Enums"]["ticket_status"]
          ticket_id: string
        }[]
      }
      search_profiles: {
        Args: {
          _limit?: number
          _roles?: Database["public"]["Enums"]["app_role"][]
          _term: string
        }
        Returns: {
          display_name: string
          first_name: string
          id: string
          last_name: string
          roles: string[]
          username: string
        }[]
      }
      search_students_for_event: {
        Args: { _event_id: string; _limit?: number; _term: string }
        Returns: {
          class_name: string
          first_name: string
          id: string
          last_name: string
        }[]
      }
      search_students_for_timetable: {
        Args: { _limit?: number; _term: string }
        Returns: {
          academic_year: string
          class_id: string
          class_name: string
          first_name: string
          last_name: string
          student_id: string
        }[]
      }
      seed_timetable_draft_teachers: {
        Args: { p_draft_id: string }
        Returns: number
      }
      self_checkin_club: { Args: { _qr_code_data: string }; Returns: Json }
      self_checkin_volunteer: { Args: { _qr_code_data: string }; Returns: Json }
      set_public_ticket_attendance: {
        Args: {
          _status: Database["public"]["Enums"]["ticket_status"]
          _ticket_id: string
        }
        Returns: undefined
      }
      set_ticket_attendance: {
        Args: {
          _notes?: string
          _status: Database["public"]["Enums"]["ticket_status"]
          _ticket_id: string
        }
        Returns: undefined
      }
      set_timetable_draft_alternation: {
        Args: { p_draft_id: string; p_ids: string[] }
        Returns: string
      }
      staff_visible_student_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      student_book_event: { Args: { _event_id: string }; Returns: Json }
      student_cancel_reservation: {
        Args: { _reservation_id: string }
        Returns: undefined
      }
      submit_club_enrollment: {
        Args: { _answers?: Json; _club_id: string }
        Returns: string
      }
      submit_feedback_response: {
        Args: {
          _answers: Json
          _form_id: string
          _identified: boolean
          _response_id?: string
          _teacher_id: string
        }
        Returns: string
      }
      submit_volunteer_enrollment: {
        Args: { _answers?: Json; _project_id: string }
        Returns: string
      }
      sync_event_coordinator_classes: {
        Args: { _event_id: string }
        Returns: undefined
      }
      sync_teacher_classes_from_schedule: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      vr_mark_prepared: {
        Args: { _prepared: boolean; _reservation_id: string }
        Returns: Json
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "student"
        | "homeroom_teacher"
        | "coordinator_teacher"
        | "teacher"
        | "manager"
        | "cse"
      club_attendance_status: "present" | "late" | "absent"
      club_enrollment_status: "enrolled" | "withdrawn" | "pending" | "rejected"
      club_status: "draft" | "active" | "archived"
      competition_category:
        | "international"
        | "olimpiada_nationala"
        | "concurs_finantat"
        | "concurs_nefinantat"
      competition_department:
        | "matematica"
        | "limba_romana"
        | "engleza"
        | "franceza"
        | "informatica"
        | "geografie"
        | "istorie"
        | "fizica"
        | "chimie"
        | "religie"
        | "arte"
        | "stiinte_umaniste"
        | "biologie"
        | "sport"
        | "tehnologii"
        | "alte_limbi"
        | "socio_umane"
        | "interdisciplinar"
        | "proiecte_educative"
      competition_prize:
        | "locul_1"
        | "locul_2"
        | "locul_3"
        | "mentiune"
        | "aur"
        | "argint"
        | "bronz"
        | "participare"
      competition_stage:
        | "locala"
        | "sector"
        | "municipiu"
        | "nationala"
        | "internationala"
      event_status: "draft" | "published" | "closed" | "cancelled"
      feedback_anonymity: "anonymous" | "identified" | "anonymous_optional"
      feedback_audience: "students" | "teachers"
      feedback_form_status: "draft" | "active" | "closed"
      feedback_question_type:
        | "single_choice"
        | "multi_choice"
        | "dropdown"
        | "scale"
        | "open_text"
      feedback_type: "general" | "teacher_feedback" | "teacher_survey"
      file_category: "event_dossier" | "form_template"
      form_submission_status: "uploaded" | "reviewed" | "accepted" | "rejected"
      import_batch_status: "pending" | "processing" | "completed" | "failed"
      portfolio_board_pick_mode:
        | "random"
        | "balanced"
        | "no_repeat"
        | "no_absent"
        | "no_today"
        | "manual"
      portfolio_involvement_status: "pending" | "approved" | "rejected"
      portfolio_involvement_type:
        | "voluntariat"
        | "ajutor"
        | "proiect"
        | "eveniment"
        | "sprijin"
        | "club"
        | "materiale"
      reservation_status: "reserved" | "cancelled"
      session_status: "draft" | "active" | "closed" | "archived"
      ticket_status:
        | "reserved"
        | "cancelled"
        | "present"
        | "late"
        | "absent"
        | "excused"
      volunteer_project_status: "draft" | "active" | "closed"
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
        "student",
        "homeroom_teacher",
        "coordinator_teacher",
        "teacher",
        "manager",
        "cse",
      ],
      club_attendance_status: ["present", "late", "absent"],
      club_enrollment_status: ["enrolled", "withdrawn", "pending", "rejected"],
      club_status: ["draft", "active", "archived"],
      competition_category: [
        "international",
        "olimpiada_nationala",
        "concurs_finantat",
        "concurs_nefinantat",
      ],
      competition_department: [
        "matematica",
        "limba_romana",
        "engleza",
        "franceza",
        "informatica",
        "geografie",
        "istorie",
        "fizica",
        "chimie",
        "religie",
        "arte",
        "stiinte_umaniste",
        "biologie",
        "sport",
        "tehnologii",
        "alte_limbi",
        "socio_umane",
        "interdisciplinar",
        "proiecte_educative",
      ],
      competition_prize: [
        "locul_1",
        "locul_2",
        "locul_3",
        "mentiune",
        "aur",
        "argint",
        "bronz",
        "participare",
      ],
      competition_stage: [
        "locala",
        "sector",
        "municipiu",
        "nationala",
        "internationala",
      ],
      event_status: ["draft", "published", "closed", "cancelled"],
      feedback_anonymity: ["anonymous", "identified", "anonymous_optional"],
      feedback_audience: ["students", "teachers"],
      feedback_form_status: ["draft", "active", "closed"],
      feedback_question_type: [
        "single_choice",
        "multi_choice",
        "dropdown",
        "scale",
        "open_text",
      ],
      feedback_type: ["general", "teacher_feedback", "teacher_survey"],
      file_category: ["event_dossier", "form_template"],
      form_submission_status: ["uploaded", "reviewed", "accepted", "rejected"],
      import_batch_status: ["pending", "processing", "completed", "failed"],
      portfolio_board_pick_mode: [
        "random",
        "balanced",
        "no_repeat",
        "no_absent",
        "no_today",
        "manual",
      ],
      portfolio_involvement_status: ["pending", "approved", "rejected"],
      portfolio_involvement_type: [
        "voluntariat",
        "ajutor",
        "proiect",
        "eveniment",
        "sprijin",
        "club",
        "materiale",
      ],
      reservation_status: ["reserved", "cancelled"],
      session_status: ["draft", "active", "closed", "archived"],
      ticket_status: [
        "reserved",
        "cancelled",
        "present",
        "late",
        "absent",
        "excused",
      ],
      volunteer_project_status: ["draft", "active", "closed"],
    },
  },
} as const
