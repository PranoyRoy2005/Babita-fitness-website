import { useRef, useState } from 'react';
import { AlertCircle, ImagePlus, Plus, Trash2, Upload, Video, X } from 'lucide-react';
import { useData } from '../../store/DataContext';
import {
  processImageForUpload,
  safeImageUrl,
  safeVideoUrl,
  validateVideoFile,
} from '../../lib/media';
import { STUDIO_IMAGES } from '../../lib/images';
import { siteMediaService, type MediaFolder } from '../../lib/supabase/services';
import type { WebsiteGalleryItem } from '../../types';
import { Button } from '../ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '../ui/Card';
import { Input, Select, Textarea } from '../ui/Input';
import { useToast } from '../ui/Toast';
import { SafeImage } from '../ui/SafeImage';

const GALLERY_CATEGORY_OPTIONS: Array<{
  value: WebsiteGalleryItem['category'];
  label: string;
}> = [
  { value: 'Yoga Practice', label: 'Yoga Practice' },
  { value: 'Group Sessions', label: 'Group Sessions' },
  { value: 'Personal Sessions', label: 'Personal Sessions' },
  { value: 'Wellness Activities', label: 'Wellness Activities' },
  { value: 'Events & Achievements', label: 'Events & Achievements' },
];

interface ImagePickerProps {
  label: string;
  folder: MediaFolder;
  value: string;
  onChange: (nextUrl: string, storagePath?: string) => void;
  previewClass?: string;
  maxWidth?: number;
  preserveAlpha?: boolean;
  helperText?: string;
  fallbackUrl?: string;
}

function ImageUploadOrUrlField({
  label,
  folder,
  value,
  onChange,
  previewClass = 'h-24 w-36',
  maxWidth = 1280,
  preserveAlpha = false,
  helperText,
  fallbackUrl,
}: ImagePickerProps) {
  const { user, isLiveAuth } = useData();
  const { notify } = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const previewSrc = safeImageUrl(value) ?? (fallbackUrl ? safeImageUrl(fallbackUrl) : null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    const res = await processImageForUpload(file, { maxWidth, preserveAlpha });
    if (res.error || !res.dataUrl) {
      setUploading(false);
      notify('Image upload failed', res.error ?? 'Could not process image.', 'error');
      return;
    }

    if (isLiveAuth && user?.role === 'admin') {
      // 1) Primary: direct browser-to-Supabase Storage upload (works natively on Vercel + fast CDN)
      if (res.blob && res.mime && res.ext) {
        const direct = await siteMediaService.uploadImageDirect(folder, res.blob, res.mime, res.ext);
        if (direct.data) {
          setUploading(false);
          onChange(direct.data.url, direct.data.storagePath);
          notify('Saved to cloud', 'Optimized WebP image is live for all visitors on every device.');
          return;
        }
        // 2) Fallback: Express backend upload route (if running on Node host)
        if (folder !== 'video') {
          const fallback = await siteMediaService.uploadImage(folder, res.dataUrl);
          if (fallback.data) {
            setUploading(false);
            onChange(fallback.data.url, fallback.data.storagePath);
            notify('Saved to cloud', 'Your image is live for all visitors on every device.');
            return;
          }
        }
        setUploading(false);
        notify(
          'Cloud upload failed — run SQL setup first',
          `${direct.error ?? 'Supabase Storage bucket "site-media" is not ready.'} Run supabase/migrations/20270102_site_media_storage.sql in Supabase SQL Editor.`,
          'error'
        );
        return;
      }
    }

    setUploading(false);
    onChange(res.dataUrl);
    notify('Image preview ready', 'Connect Supabase Storage so all visitors see this image.');
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div
          className={`shrink-0 overflow-hidden rounded-sm border border-[#E3DDD0] bg-[#FAF8F3] flex items-center justify-center ${previewClass}`}
        >
          {previewSrc ? (
            <SafeImage
              src={previewSrc}
              alt={label}
              fallbackTitle={label}
              className={
                preserveAlpha ? 'h-full w-full object-contain p-1.5' : 'h-full w-full object-cover'
              }
            />
          ) : (
            <ImagePlus className="h-5 w-5 text-[#8A948D]" />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <Input
            label={label}
            placeholder="https://... or upload an image file"
            value={value.startsWith('data:image/') ? '' : value}
            onChange={(e) => onChange(e.target.value)}
            helper={
              value.startsWith('data:image/')
                ? 'Uploaded image is currently active. Paste a URL or upload again to replace it.'
                : helperText
            }
          />
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => void handleFile(e)}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              loading={uploading}
              leftIcon={<Upload className="h-3.5 w-3.5" />}
              onClick={() => fileRef.current?.click()}
            >
              {value ? 'Replace Image' : 'Upload Image'}
            </Button>
            {value && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                leftIcon={<X className="h-3.5 w-3.5" />}
                onClick={() => onChange('')}
              >
                Clear
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function WebsiteMediaManager() {
  const {
    settings,
    galleryItems,
    user,
    isLiveAuth,
    mediaSyncError,
    updateSettings,
    addGalleryItem,
    updateGalleryItem,
    deleteGalleryItem,
  } = useData();
  const { notify } = useToast();
  const videoFileRef = useRef<HTMLInputElement | null>(null);
  const [videoUploading, setVideoUploading] = useState(false);
  const [newGalleryTitle, setNewGalleryTitle] = useState('');
  const [newGalleryCategory, setNewGalleryCategory] =
    useState<WebsiteGalleryItem['category']>('Yoga Practice');
  const [newGalleryCaption, setNewGalleryCaption] = useState('');
  const [newGalleryImage, setNewGalleryImage] = useState('');
  const [newGalleryStoragePath, setNewGalleryStoragePath] = useState<string | undefined>(undefined);

  const handleVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const check = validateVideoFile(file);
    if (!check.valid) {
      notify('Invalid video', check.error ?? 'Choose an MP4 or WebM file under 45 MB.', 'error');
      return;
    }
    if (!isLiveAuth || user?.role !== 'admin') {
      notify('Cloud sign-in required', 'Sign in as admin to upload background video.', 'error');
      return;
    }
    setVideoUploading(true);
    const uploaded = await siteMediaService.uploadVideoDirect(file, check.mime, check.ext);
    setVideoUploading(false);
    if (uploaded.error || !uploaded.data) {
      notify(
        'Video upload failed',
        `${uploaded.error ?? 'Bucket "site-media" is not ready.'} Run supabase/migrations/20270102_site_media_storage.sql in Supabase SQL Editor.`,
        'error'
      );
      return;
    }
    updateSettings({ heroVideoUrl: uploaded.data.url });
    notify('Hero video uploaded', 'Your background video is now saved in cloud storage for all visitors.');
  };

  const handleAddGallery = (e: React.FormEvent) => {
    e.preventDefault();
    const safeUrl = safeImageUrl(newGalleryImage);
    if (!safeUrl) {
      notify('Image required', 'Please upload a photo or paste a valid image URL.', 'error');
      return;
    }
    if (!newGalleryTitle.trim()) {
      notify('Title required', 'Please enter a short title for this photograph.', 'error');
      return;
    }
    addGalleryItem({
      title: newGalleryTitle.trim(),
      category: newGalleryCategory,
      caption: newGalleryCaption.trim(),
      image: safeUrl,
      storagePath: newGalleryStoragePath,
      isPlaceholder: false,
    });
    setNewGalleryTitle('');
    setNewGalleryCaption('');
    setNewGalleryImage('');
    setNewGalleryStoragePath(undefined);
    notify('Photo added', 'The image now appears in your public gallery.');
  };

  const validHeroVideo = safeVideoUrl(settings.heroVideoUrl);

  return (
    <div className="space-y-8">
      {mediaSyncError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-sm border border-[#E2C5C2] bg-[#FCF7F6] px-4 py-3 text-xs leading-relaxed text-[#7A3530]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#8F2D27]" />
          <div>
            <p className="font-medium">Cloud media sync needs one Supabase setup step</p>
            <p className="mt-0.5">{mediaSyncError}</p>
          </div>
        </div>
      )}

      {/* Brand Logo & Hero Media */}
      <Card padding="lg">
        <CardHeader>
          <div>
            <CardTitle>Brand Logo &amp; Landing Page Media</CardTitle>
            <CardDescription>
              Upload a logo beside &ldquo;{settings.brandName}&rdquo; in the header, update your
              hero wallpaper or background video, and customize photos and descriptions across the
              public website.
            </CardDescription>
          </div>
        </CardHeader>

        <div className="mt-6 space-y-8">
          {/* Logo */}
          <div className="space-y-2 border-b border-[#EFEAE0] pb-6">
            <h3 className="font-serif text-base font-medium text-[#163324]">
              Top-Left Brand Logo
            </h3>
            <p className="text-xs text-[#5D6B61]">
              When set, the logo appears beside &ldquo;{settings.brandName}&rdquo; in the top-left
              navigation bar and smoothly shifts the brand name beside it. Square transparent PNG
              logos look sharpest.
            </p>
            <div className="pt-2">
              <ImageUploadOrUrlField
                label="Logo image URL"
                folder="logo"
                value={settings.logoUrl ?? ''}
                onChange={(url) => updateSettings({ logoUrl: url })}
                previewClass="h-20 w-20"
                maxWidth={256}
                preserveAlpha
                helperText="Recommended: square PNG with transparent background (max 256×256px saved)."
              />
            </div>
          </div>

          {/* Hero Wallpaper Image & Description */}
          <div className="space-y-4 border-b border-[#EFEAE0] pb-6">
            <div>
              <h3 className="font-serif text-base font-medium text-[#163324]">
                Landing Page Hero Background Image
              </h3>
              <p className="text-xs text-[#5D6B61]">
                Used as the hero wallpaper (and as the poster frame when a background video is set).
              </p>
            </div>
            <ImageUploadOrUrlField
              label="Hero wallpaper image URL"
              folder="hero"
              value={settings.heroImageUrl ?? ''}
              onChange={(url) => updateSettings({ heroImageUrl: url })}
              previewClass="h-28 w-48"
              maxWidth={1600}
              fallbackUrl={STUDIO_IMAGES.heroStudio}
              helperText="Leave empty to keep the default sunlit yoga room image."
            />
            <Input
              label="Hero image description (alt text)"
              value={settings.heroImageAlt ?? ''}
              onChange={(e) => updateSettings({ heroImageAlt: e.target.value })}
              placeholder="Describe the hero photograph for visitors and search engines"
            />
          </div>

          {/* Hero Background Video */}
          <div className="space-y-4 border-b border-[#EFEAE0] pb-6">
            <div className="flex items-start gap-2.5">
              <Video className="mt-0.5 h-4 w-4 shrink-0 text-[#5F7A61]" />
              <div>
                <h3 className="font-serif text-base font-medium text-[#163324]">
                  Landing Page Background Video
                </h3>
                <p className="text-xs text-[#5D6B61]">
                  Paste a direct HTTPS link to an MP4 or WebM video file to loop silently behind the
                  hero headline and white social icons. Leave blank to display the hero image.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <Input
                    label="Hero video URL (.mp4 or .webm)"
                    type="url"
                    value={settings.heroVideoUrl ?? ''}
                    onChange={(e) => updateSettings({ heroVideoUrl: e.target.value })}
                    placeholder="https://... or upload an MP4/WebM file below"
                  />
                </div>
                {settings.heroVideoUrl && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    leftIcon={<X className="h-3.5 w-3.5" />}
                    onClick={() => updateSettings({ heroVideoUrl: '' })}
                  >
                    Remove Video
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={videoFileRef}
                  type="file"
                  accept="video/mp4,video/webm"
                  className="hidden"
                  onChange={(e) => void handleVideoFile(e)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={videoUploading}
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => videoFileRef.current?.click()}
                >
                  {videoUploading ? 'Uploading Video...' : 'Upload MP4 / WebM Video'}
                </Button>
                <span className="text-xs text-[#6B776E]">
                  Up to 45 MB (short looping 1080p/720p clips load fastest).
                </span>
              </div>
            </div>

            {validHeroVideo && (
              <div className="overflow-hidden rounded-sm border border-[#E3DDD0] bg-[#102419] max-w-md aspect-video">
                <video
                  src={validHeroVideo}
                  poster={safeImageUrl(settings.heroImageUrl) ?? STUDIO_IMAGES.heroStudio}
                  controls
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  className="h-full w-full object-cover"
                />
              </div>
            )}
          </div>

          {/* Founder / About Photo */}
          <div className="space-y-4 border-b border-[#EFEAE0] pb-6">
            <div>
              <h3 className="font-serif text-base font-medium text-[#163324]">
                About {settings.founderName} Portrait Image
              </h3>
              <p className="text-xs text-[#5D6B61]">
                Shown in the About section on the Homepage and About page. Leave empty to show the
                branded emblem frame.
              </p>
            </div>
            <ImageUploadOrUrlField
              label="Portrait image URL"
              folder="founder"
              value={settings.founderImageUrl ?? ''}
              onChange={(url) => updateSettings({ founderImageUrl: url })}
              previewClass="h-32 w-28"
              maxWidth={900}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Portrait description (alt text)"
                value={settings.founderImageAlt ?? ''}
                onChange={(e) => updateSettings({ founderImageAlt: e.target.value })}
                placeholder="Describe this photo"
              />
              <Input
                label="Caption under photo"
                value={settings.founderImageCaption ?? ''}
                onChange={(e) => updateSettings({ founderImageCaption: e.target.value })}
                placeholder={`${settings.founderName} · ${settings.founderRole}`}
              />
            </div>
          </div>

          {/* Contact Page Photo */}
          <div className="space-y-4">
            <div>
              <h3 className="font-serif text-base font-medium text-[#163324]">
                Contact Page Image
              </h3>
              <p className="text-xs text-[#5D6B61]">
                Shown alongside studio contact details. Defaults to your hero wallpaper if left
                blank.
              </p>
            </div>
            <ImageUploadOrUrlField
              label="Contact page image URL"
              folder="contact"
              value={settings.contactImageUrl ?? ''}
              onChange={(url) => updateSettings({ contactImageUrl: url })}
              previewClass="h-28 w-44"
              maxWidth={1280}
              fallbackUrl={safeImageUrl(settings.heroImageUrl) ?? STUDIO_IMAGES.heroStudio}
            />
            <Input
              label="Contact image description (alt text)"
              value={settings.contactImageAlt ?? ''}
              onChange={(e) => updateSettings({ contactImageAlt: e.target.value })}
              placeholder="Describe the contact page photograph"
            />
          </div>
        </div>
      </Card>

      {/* Gallery Photos & Rewritable Descriptions */}
      <Card padding="lg">
        <CardHeader>
          <div>
            <CardTitle>Gallery Photos &amp; Descriptions</CardTitle>
            <CardDescription>
              Add authentic Babita Fitness photographs, replace any picture, or rewrite its title
              and description anytime. Uploaded photos sync via Supabase Storage (1 GB free quota —
              thousands of optimized photos shared across all devices).
            </CardDescription>
          </div>
        </CardHeader>

        {/* Add New Gallery Photo Form */}
        <form
          onSubmit={handleAddGallery}
          className="mt-6 rounded-sm border border-[#E3DDD0] bg-[#FAF8F3] p-4 sm:p-5 space-y-4"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-[#5F7A61]">
            Add New Gallery Photo
          </p>
          <ImageUploadOrUrlField
            label="Photo URL"
            folder="gallery"
            value={newGalleryImage}
            onChange={(url, storagePath) => {
              setNewGalleryImage(url);
              setNewGalleryStoragePath(storagePath);
            }}
            previewClass="h-24 w-36"
            maxWidth={1200}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Photo title"
              required
              value={newGalleryTitle}
              onChange={(e) => setNewGalleryTitle(e.target.value)}
              placeholder="e.g., Morning Group Practice"
            />
            <Select
              label="Category"
              value={newGalleryCategory}
              onChange={(e) =>
                setNewGalleryCategory(e.target.value as WebsiteGalleryItem['category'])
              }
              options={GALLERY_CATEGORY_OPTIONS}
            />
          </div>
          <Textarea
            label="Image description"
            rows={2}
            value={newGalleryCaption}
            onChange={(e) => setNewGalleryCaption(e.target.value)}
            placeholder="Write a calm, accurate description for this photo..."
          />
          <Button type="submit" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />}>
            Add to Gallery
          </Button>
        </form>

        {/* Existing Gallery Items */}
        {galleryItems.length === 0 ? (
          <p className="mt-6 text-center text-sm text-[#6B776E] py-6">
            No gallery photographs added yet. Use the form above to publish real Babita Fitness
            photos.
          </p>
        ) : (
          <div className="mt-6 divide-y divide-[#EFEAE0]">
            {galleryItems.map((item) => (
              <div key={item.id} className="space-y-4 py-6">
                <ImageUploadOrUrlField
                  label="Replace image URL"
                  folder="gallery"
                  value={item.image}
                  onChange={(url, storagePath) =>
                    updateGalleryItem(item.id, {
                      image: url,
                      storagePath: storagePath ?? undefined,
                    })
                  }
                  previewClass="h-24 w-36"
                  maxWidth={1200}
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Title"
                    value={item.title}
                    onChange={(e) => updateGalleryItem(item.id, { title: e.target.value })}
                  />
                  <Select
                    label="Category"
                    value={item.category}
                    onChange={(e) =>
                      updateGalleryItem(item.id, {
                        category: e.target.value as WebsiteGalleryItem['category'],
                      })
                    }
                    options={GALLERY_CATEGORY_OPTIONS}
                  />
                </div>
                <Textarea
                  label="Image description"
                  rows={2}
                  value={item.caption}
                  onChange={(e) => updateGalleryItem(item.id, { caption: e.target.value })}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      deleteGalleryItem(item.id);
                      notify('Gallery photo removed', item.title);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-[#8F2D27] hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove Photo
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
