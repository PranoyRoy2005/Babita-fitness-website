export type DbUserRole = 'admin' | 'student';
export type DbClassType = 'personal' | 'group';
export type DbAttendanceStatus = 'present' | 'absent' | 'trainer_off';
export type DbFeeCategory = 'admission' | 'monthly';
export type DbFeeStatus = 'paid' | 'pending';
export type DbPaymentMode = 'UPI' | 'Cash' | 'Bank Transfer';
export type DbInquiryStatus = 'New' | 'Under Review' | 'Accepted' | 'Rejected';

export type DbUser = {
  id: string;
  email: string;
  phone: string | null;
  role: DbUserRole;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
};

export type DbStudentProfile = {
  user_id: string;
  full_name: string;
  age: number;
  phone_number: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  class_type: DbClassType;
  fee_due_day: number; // 1–31 individual monthly deadline
  joined_date: string;
  created_at: string;
  updated_at?: string;
};

export type DbBatch = {
  id: string;
  batch_name: string;
  class_type: DbClassType;
  start_time: string;
  end_time: string;
  days_of_week: string[];
  created_at: string;
  updated_at?: string;
};

export type DbBatchEnrollment = {
  id: string;
  batch_id: string;
  student_id: string;
  enrolled_at: string;
};

export type DbAttendance = {
  id: string;
  student_id: string;
  batch_id: string;
  date: string;
  status: DbAttendanceStatus;
  note: string | null;
  created_at: string;
  updated_at?: string;
};

export type DbFee = {
  id: string;
  student_id: string;
  fee_category: DbFeeCategory;
  month_year: string; // YYYY-MM
  amount: number;
  due_date: string; // YYYY-MM-DD stored per record
  due_date_overridden: boolean;
  status: DbFeeStatus;
  paid_on: string | null;
  payment_mode: DbPaymentMode | null;
  created_at: string;
  updated_at?: string;
};

export type DbMonthlyWeight = {
  id: string;
  student_id: string;
  month_year: string; // YYYY-MM
  weight_kg: number;
  recorded_date: string;
  created_at: string;
  updated_at?: string;
};

export type DbCoachingInquiry = {
  id: string;
  full_name: string;
  age: number;
  gender: string | null;
  phone_number: string;
  email: string | null;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  preferred_class_type: 'Personal Yoga' | 'Group Yoga';
  preferred_class_timing: string;
  previous_experience: string;
  wellness_goals: string | null;
  additional_information: string | null;
  inquiry_status: DbInquiryStatus;
  admin_notes: string | null;
  student_account_created: boolean;
  created_at: string;
  updated_at?: string;
};

export type DbGalleryCategory =
  | 'Yoga Practice'
  | 'Group Sessions'
  | 'Personal Sessions'
  | 'Wellness Activities'
  | 'Events & Achievements';

export type DbSiteSettings = {
  id: string;
  settings: Record<string, unknown>;
  updated_at?: string;
};

export type DbWebsiteGalleryItem = {
  id: string;
  title: string;
  category: DbGalleryCategory;
  caption: string;
  image_url: string;
  storage_path: string | null;
  sort_order: number;
  created_at: string;
  updated_at?: string;
};

export interface DbResult<T> {
  data: T | null;
  error: string | null;
}

export type Database = {
  public: {
    Tables: {
      users: {
        Row: DbUser;
        Insert: Omit<DbUser, 'created_at'> & { created_at?: string };
        Update: Partial<Omit<DbUser, 'id' | 'created_at'>>;
        Relationships: [];
      };
      student_profiles: {
        Row: DbStudentProfile;
        Insert: Omit<DbStudentProfile, 'created_at' | 'fee_due_day'> & {
          fee_due_day?: number;
          created_at?: string;
        };
        Update: Partial<Omit<DbStudentProfile, 'user_id' | 'created_at'>>;
        Relationships: [];
      };
      batches: {
        Row: DbBatch;
        Insert: Omit<DbBatch, 'id' | 'created_at'> & { id?: string; created_at?: string };
        Update: Partial<Omit<DbBatch, 'id' | 'created_at'>>;
        Relationships: [];
      };
      batch_enrollments: {
        Row: DbBatchEnrollment;
        Insert: Omit<DbBatchEnrollment, 'id' | 'enrolled_at'> & { id?: string; enrolled_at?: string };
        Update: Partial<Omit<DbBatchEnrollment, 'id' | 'enrolled_at'>>;
        Relationships: [];
      };
      attendance: {
        Row: DbAttendance;
        Insert: Omit<DbAttendance, 'id' | 'created_at'> & { id?: string; created_at?: string };
        Update: Partial<Omit<DbAttendance, 'id' | 'created_at'>>;
        Relationships: [];
      };
      fees: {
        Row: DbFee;
        Insert: Omit<DbFee, 'id' | 'created_at' | 'due_date' | 'due_date_overridden'> & {
          id?: string;
          due_date?: string;
          due_date_overridden?: boolean;
          created_at?: string;
        };
        Update: Partial<Omit<DbFee, 'id' | 'created_at'>>;
        Relationships: [];
      };
      monthly_weights: {
        Row: DbMonthlyWeight;
        Insert: Omit<DbMonthlyWeight, 'id' | 'created_at'> & { id?: string; created_at?: string };
        Update: Partial<Omit<DbMonthlyWeight, 'id' | 'created_at'>>;
        Relationships: [];
      };
      coaching_inquiries: {
        Row: DbCoachingInquiry;
        Insert: Omit<
          DbCoachingInquiry,
          'id' | 'created_at' | 'inquiry_status' | 'student_account_created' | 'admin_notes'
        > & {
          id?: string;
          created_at?: string;
          inquiry_status?: DbInquiryStatus;
          student_account_created?: boolean;
          admin_notes?: string | null;
        };
        Update: Partial<Omit<DbCoachingInquiry, 'id' | 'created_at'>>;
        Relationships: [];
      };
      site_settings: {
        Row: DbSiteSettings;
        Insert: { id?: string; settings: Record<string, unknown>; updated_at?: string };
        Update: { settings?: Record<string, unknown>; updated_at?: string };
        Relationships: [];
      };
      website_gallery_items: {
        Row: DbWebsiteGalleryItem;
        Insert: Omit<DbWebsiteGalleryItem, 'id' | 'created_at' | 'updated_at' | 'sort_order' | 'storage_path' | 'caption'> & {
          id?: string;
          caption?: string;
          storage_path?: string | null;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<DbWebsiteGalleryItem, 'id' | 'created_at'>>;
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_studio_admin: { Args: Record<string, never>; Returns: boolean };
      is_active_student: { Args: Record<string, never>; Returns: boolean };
      calculate_monthly_due_date: {
        Args: { p_month_year: string; p_due_day: number };
        Returns: string;
      };
      compute_fee_overdue: {
        Args: { p_status: string; p_due_date: string };
        Returns: boolean;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
