export const STUDIO_IMAGES = {
  heroStudio: '/src/assets/images/hero_yoga_studio_1798787416290.jpg',
  founderPortrait: '/src/assets/images/babita_founder_portrait_1798787417143.jpg',
  groupClass: '/src/assets/images/group_yoga_class_1798787417249.jpg',
  meditationNature: '/src/assets/images/yoga_meditation_nature_1798787416654.jpg',
  stretchingFlexibility: '/src/assets/images/yoga_stretching_flexibility_1798787417156.jpg',
} as const;

export const GALLERY_CATEGORIES = [
  'Yoga Practice',
  'Group Sessions',
  'Personal Sessions',
  'Wellness Activities',
  'Events & Achievements',
] as const;

export type GalleryCategory = (typeof GALLERY_CATEGORIES)[number];

export interface GalleryItem {
  id: string;
  title: string;
  category: GalleryCategory;
  caption: string;
  image?: string;
  isPlaceholder?: boolean;
}

export const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'gal-1',
    title: 'Calm Studio Environment',
    category: 'Yoga Practice',
    caption: 'A quiet, sunlit space prepared with natural cork mats and indoor greenery.',
    image: STUDIO_IMAGES.heroStudio,
  },
  {
    id: 'gal-2',
    title: 'Side-Body Mobility & Alignment',
    category: 'Yoga Practice',
    caption: 'Progressive stretching built for sustainable flexibility and joint comfort.',
    image: STUDIO_IMAGES.stretchingFlexibility,
  },
  {
    id: 'gal-3',
    title: 'Guided Group Alignment',
    category: 'Group Sessions',
    caption: 'Structured group sessions encouraging steady practice and calm attention.',
    image: STUDIO_IMAGES.groupClass,
  },
  {
    id: 'gal-4',
    title: 'One-to-One Personal Guidance',
    category: 'Personal Sessions',
    caption: 'Individual instruction led by Babita Roy tailored to comfort and pace.',
    image: STUDIO_IMAGES.founderPortrait,
  },
  {
    id: 'gal-5',
    title: 'Outdoor Pranayama & Mindfulness',
    category: 'Wellness Activities',
    caption: 'Morning breathwork and meditation practiced in quiet natural surroundings.',
    image: STUDIO_IMAGES.meditationNature,
  },
  {
    id: 'gal-6',
    title: 'Event & Recognition Photo Slot',
    category: 'Events & Achievements',
    caption:
      'Reserved for verified workshop, community event, and achievement photographs supplied by Babita Fitness.',
    isPlaceholder: true,
  },
];
