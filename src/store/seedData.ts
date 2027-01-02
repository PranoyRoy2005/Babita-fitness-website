import type {
  AccountCredential,
  AchievementItem,
  AttendanceRecord,
  Batch,
  FeeRecord,
  Inquiry,
  Student,
  StudioSettings,
  TestimonialItem,
  WeightLog,
  YogaProgram,
} from '../types';

export const INITIAL_SETTINGS: StudioSettings = {
  brandName: 'Babita Fitness',
  founderName: 'Babita Roy',
  founderRole: 'Founder & Yoga Instructor',
  tagline: 'Yoga coaching for consistency, strength, flexibility, and mind-body balance.',
  heroTitle: 'Find Your Balance. Strengthen Your Body. Transform Your Life.',
  heroSubtitle:
    'Guided by Babita Roy, Babita Fitness offers personal one-to-one yoga coaching and supportive group classes focused on steady progress, mindful movement, and lasting wellness.',
  founderBioShort:
    'Babita Roy guides students toward sustainable health through classical yoga practice, breath awareness, and patient, individualized attention.',
  founderBioFull:
    'Founded by Babita Roy, Babita Fitness offers a calm, supportive space for steady yoga practice. Each session emphasizes mindful movement, posture alignment, and consistent routines tailored to the individual student.',
  teachingPhilosophy:
    'Consistency, flexibility, physical wellness, mind-body balance, healthy living, and personal guidance form the foundation of every class.',
  wellnessApproach:
    'Every student begins from where they are today. Sessions balance gentle mobility, strength building, breath control, and quiet rest so yoga becomes a sustainable part of everyday life.',
  professionalJourney:
    'Dedicated to guiding personal and group yoga students through structured, attentive coaching focused on long-term physical and mental well-being.',
  address: '',
  city: '',
  phone: '',
  email: '',
  studioHours: 'Available timings shared upon inquiry',
  currencySymbol: '₹',
  instagramHandle: '',
  instagramUrl: '',
  facebookUrl: '',
  whatsappNumber: '',
  logoUrl: '',
  heroImageUrl: '',
  heroImageAlt: 'Sunlit yoga practice room with cork mats and indoor greenery',
  heroVideoUrl: '',
  founderImageUrl: '',
  founderImageAlt: 'Babita Roy — Founder & Yoga Instructor',
  founderImageCaption: '',
  contactImageUrl: '',
  contactImageAlt: 'Calm sunlit yoga practice space with cork mats and greenery',
};

export const INITIAL_ACHIEVEMENTS: AchievementItem[] = [];

export const INITIAL_TESTIMONIALS: TestimonialItem[] = [];

export const INITIAL_PROGRAMS: YogaProgram[] = [
  {
    id: 'prog-personal',
    name: 'Personal Yoga Classes',
    category: 'Personal Coaching',
    level: 'All Levels',
    durationMinutes: 60,
    sessionsPerWeek: 'Flexible schedule arranged individually',
    monthlyFee: 0,
    scheduleNote: 'Schedule arranged directly upon inquiry',
    priceNote: 'Shared upon inquiry',
    summary:
      'One-to-one yoga coaching designed around your personal goals, comfort, routine, and pace.',
    highlights: [
      'One-to-one sessions tailored to your goals',
      'Individual attention to posture and alignment',
      'Flexible scheduling based on availability',
      'Personalized guidance and steady progress tracking',
    ],
    imageKey: 'founderPortrait',
    featured: true,
  },
  {
    id: 'prog-morning-group',
    name: 'Group Yoga Classes',
    category: 'Group Class',
    level: 'Beginner Friendly',
    durationMinutes: 60,
    sessionsPerWeek: 'Structured weekly batch schedule',
    monthlyFee: 0,
    scheduleNote: 'Batch timings shared upon inquiry',
    priceNote: 'Shared upon inquiry',
    summary:
      'A calm, encouraging group learning environment with structured sessions and shared practice energy.',
    highlights: [
      'Group learning environment with clear guidance',
      'Structured class schedules for steady consistency',
      'Shared practice that keeps motivation calm and focused',
      'Supportive community suitable for beginners and returning students',
    ],
    imageKey: 'groupClass',
    featured: true,
  },
  {
    id: 'prog-flexibility',
    name: 'Strength & Flexibility Practice',
    category: 'Group Class',
    level: 'All Levels',
    durationMinutes: 60,
    sessionsPerWeek: 'Batch schedule shared upon inquiry',
    monthlyFee: 0,
    scheduleNote: 'Schedule shared upon inquiry',
    priceNote: 'Shared upon inquiry',
    summary:
      'Focused practice supporting joint mobility, core stability, posture, and gradual flexibility.',
    highlights: [
      'Controlled stretches for balanced strength and mobility',
      'Mindful pace protecting joints and lower back',
      'Guided cues adaptable to individual comfort',
    ],
    imageKey: 'stretchingFlexibility',
    featured: true,
  },
  {
    id: 'prog-restorative',
    name: 'Breathwork & Restorative Yoga',
    category: 'Restorative',
    level: 'All Levels',
    durationMinutes: 45,
    sessionsPerWeek: 'Batch schedule shared upon inquiry',
    monthlyFee: 0,
    scheduleNote: 'Schedule shared upon inquiry',
    priceNote: 'Shared upon inquiry',
    summary:
      'Gentle floor-based movement and guided breathing to support calm focus, recovery, and restful routines.',
    highlights: [
      'Slow restorative postures and soft stretching',
      'Breath awareness techniques for everyday balance',
      'Ideal for easing stiffness and daily stress',
    ],
    imageKey: 'meditationNature',
    featured: false,
  },
];

// All operational records must come from the live database — never hardcoded demo data.
export const INITIAL_BATCHES: Batch[] = [];
export const INITIAL_STUDENTS: Student[] = [];
export const INITIAL_ACCOUNTS: AccountCredential[] = [];
export const INITIAL_ATTENDANCE: AttendanceRecord[] = [];
export const INITIAL_FEES: FeeRecord[] = [];
export const INITIAL_WEIGHT_LOGS: WeightLog[] = [];
export const INITIAL_INQUIRIES: Inquiry[] = [];
