export const STUDIO_IMAGES = {
  // Empty sunlit yoga practice environment (zero people) — used strictly as atmospheric ambiance.
  heroStudio: '/src/assets/images/hero_yoga_studio_1798787416290.jpg',
  // Reserved keys kept for type compatibility; replaced by authentic photographs once uploaded.
  founderPortrait: '',
  groupClass: '',
  meditationNature: '',
  stretchingFlexibility: '',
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

// Populated exclusively with genuine Babita Fitness photographs once provided.
export const GALLERY_ITEMS: GalleryItem[] = [];
