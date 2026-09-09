// Hand-maintained to match supabase/migrations/20260902180958_init_schema.sql.
// Keep in sync when the schema changes (or regenerate with `supabase gen types typescript`).

export type UserRole = "athlete" | "buyer";

export type BookingStatus =
  | "pending_payment"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "refunded";

export type MinorSafeguardingMeasure = "guardian_present" | "call_recorded";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          role: UserRole;
          full_name: string;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          role: UserRole;
          full_name: string;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          role?: UserRole;
          full_name?: string;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      athlete_profiles: {
        Row: {
          id: string;
          sport: string;
          bio: string | null;
          achievements: string[];
          photo_url: string | null;
          hourly_rate_gbp: number;
          stripe_connect_account_id: string | null;
          stripe_onboarding_complete: boolean;
          is_minor: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          sport: string;
          bio?: string | null;
          achievements?: string[];
          photo_url?: string | null;
          hourly_rate_gbp: number;
          stripe_connect_account_id?: string | null;
          stripe_onboarding_complete?: boolean;
          is_minor?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          sport?: string;
          bio?: string | null;
          achievements?: string[];
          photo_url?: string | null;
          hourly_rate_gbp?: number;
          stripe_connect_account_id?: string | null;
          stripe_onboarding_complete?: boolean;
          is_minor?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      bookings: {
        Row: {
          id: string;
          athlete_id: string;
          buyer_id: string;
          scheduled_start: string;
          scheduled_end: string;
          status: BookingStatus;
          price_paid_gbp: number;
          stripe_payment_intent_id: string | null;
          google_meet_link: string | null;
          // Required (enforced by DB trigger) when the athlete is a minor.
          minor_safeguarding_measure: MinorSafeguardingMeasure | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          athlete_id: string;
          buyer_id: string;
          scheduled_start: string;
          scheduled_end: string;
          status?: BookingStatus;
          price_paid_gbp: number;
          stripe_payment_intent_id?: string | null;
          google_meet_link?: string | null;
          minor_safeguarding_measure?: MinorSafeguardingMeasure | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          athlete_id?: string;
          buyer_id?: string;
          scheduled_start?: string;
          scheduled_end?: string;
          status?: BookingStatus;
          price_paid_gbp?: number;
          stripe_payment_intent_id?: string | null;
          google_meet_link?: string | null;
          minor_safeguarding_measure?: MinorSafeguardingMeasure | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      reviews: {
        Row: {
          id: string;
          booking_id: string;
          athlete_id: string;
          buyer_id: string;
          rating: number;
          comment: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          booking_id: string;
          athlete_id: string;
          buyer_id: string;
          rating: number;
          comment?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          booking_id?: string;
          athlete_id?: string;
          buyer_id?: string;
          rating?: number;
          comment?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      // Public-safe athlete browsing view; excludes stripe_connect_account_id.
      athlete_directory: {
        Row: {
          id: string;
          full_name: string;
          avatar_url: string | null;
          sport: string;
          bio: string | null;
          achievements: string[];
          photo_url: string | null;
          hourly_rate_gbp: number;
          is_minor: boolean;
          stripe_onboarding_complete: boolean;
        };
        Relationships: [];
      };
      // Aggregated rating summary per athlete, computed from reviews.
      athlete_ratings: {
        Row: {
          athlete_id: string;
          avg_rating: number;
          review_count: number;
        };
        Relationships: [];
      };
    };
    Functions: Record<string, never>;
    Enums: {
      user_role: UserRole;
      booking_status: BookingStatus;
      minor_safeguarding_measure: MinorSafeguardingMeasure;
    };
  };
};

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type AthleteProfile = Database["public"]["Tables"]["athlete_profiles"]["Row"];
export type Booking = Database["public"]["Tables"]["bookings"]["Row"];
export type Review = Database["public"]["Tables"]["reviews"]["Row"];
export type AthleteDirectoryEntry = Database["public"]["Views"]["athlete_directory"]["Row"];
export type AthleteRating = Database["public"]["Views"]["athlete_ratings"]["Row"];
