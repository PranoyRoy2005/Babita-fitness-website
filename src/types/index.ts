export type UserRole = 'admin' | 'student';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  studentId?: string;
}

export interface AccountCredential {
  id: string;
  email: string;
  password: string;
  name: string;
  role: UserRole;
  studentId?: string;
  active: boolean;
}

export interface StudioSettings {
  brandName: string;
  founderName: string;
  founderRole: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  founderBioShort: string;
  founderBioFull: string;
  teachingPhilosophy: string;
  wellnessApproach: string;
  professionalJourney: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  studioHours: string;
  currencySymbol: string;
  instagramHandle: string;
  instagramUrl: string;
  facebookUrl: string;
  whatsappNumber: string;
  logoUrl?: string;
  heroImageUrl?: string;
  heroImageAlt?: string;
  heroVideoUrl?: string;
  founderImageUrl?: string;
  founderImageAlt?: string;
  founderImageCaption?: string;
  contactImageUrl?: string;
  contactImageAlt?: string;
}

export interface WebsiteGalleryItem {
  id: string;
  title: string;
  category:
    | 'Yoga Practice'
    | 'Group Sessions'
    | 'Personal Sessions'
    | 'Wellness Activities'
    | 'Events & Achievements';
  caption: string;
  image: string;
  storagePath?: string;
  isPlaceholder?: boolean;
}

export interface AchievementItem {
  id: string;
  title: string;
  organization: string;
  year: string;
  description: string;
  isPlaceholder: boolean;
}

export interface TestimonialItem {
  id: string;
  studentName: string;
  programLabel: string;
  quote: string;
  isPlaceholder: boolean;
}

export interface YogaProgram {
  id: string;
  name: string;
  category: 'Personal Coaching' | 'Group Class' | 'Restorative';
  level: 'All Levels' | 'Beginner Friendly' | 'Intermediate';
  durationMinutes: number;
  sessionsPerWeek: string;
  monthlyFee: number;
  scheduleNote?: string;
  priceNote?: string;
  summary: string;
  highlights: string[];
  imageKey: 'founderPortrait' | 'groupClass' | 'meditationNature' | 'stretchingFlexibility' | 'heroStudio';
  featured: boolean;
}

export interface Batch {
  id: string;
  name: string;
  programId: string;
  mode: 'Personal' | 'Group';
  days: string[];
  startTime: string;
  endTime: string;
  capacity: number;
  location: string;
  notes: string;
  active: boolean;
}

export interface Student {
  id: string;
  fullName: string;
  age?: number;
  email: string;
  phone: string;
  dateOfBirth: string;
  joinedDate: string;
  batchId: string;
  classType?: 'Personal' | 'Group';
  status: 'Active' | 'Paused' | 'Inactive';
  wellnessGoal: string;
  healthNotes: string;
  emergencyContact: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  targetWeightKg?: number;
  monthlyFeeAmount: number;
  feeDueDay: number; // 1–31 individual monthly payment deadline
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Trainer Off';

export interface AttendanceRecord {
  id: string;
  studentId: string;
  batchId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  sessionLabel?: string;
  note?: string;
}

export type FeeStatus = 'Paid' | 'Pending' | 'Overdue';

export interface FeeRecord {
  id: string;
  studentId: string;
  feeCategory?: 'admission' | 'monthly';
  billingPeriod: string; // e.g., "December 2026"
  monthYear?: string; // e.g., "2026-12"
  amount: number;
  dueDate: string; // YYYY-MM-DD calculated from student's feeDueDay or overridden
  dueDateOverridden?: boolean;
  paidDate?: string; // YYYY-MM-DD
  paymentMethod?: 'UPI' | 'Bank Transfer' | 'Cash';
  status: FeeStatus;
  notes?: string;
}

export interface WeightLog {
  id: string;
  studentId: string;
  monthYear?: string; // e.g., "2027-01" (one entry per student per month)
  date: string; // YYYY-MM-DD recorded date
  weightKg: number;
  notes?: string;
}

export type InquiryStatus = 'New' | 'Under Review' | 'Accepted' | 'Rejected';

export type PreferredClassType = 'Personal Yoga' | 'Group Yoga';

export interface CoachingInquiry {
  id: string; // UUID
  full_name: string;
  age: number;
  gender?: string;
  phone_number: string;
  email?: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  preferred_class_type: PreferredClassType;
  preferred_class_timing: string;
  previous_experience: string;
  wellness_goals?: string;
  additional_information?: string;
  inquiry_status: InquiryStatus;
  created_at: string; // ISO timestamp
  admin_notes?: string;
  student_account_created?: boolean;
}

export type Inquiry = CoachingInquiry;
