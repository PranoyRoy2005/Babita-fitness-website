import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { GALLERY_CATEGORIES, type GalleryCategory } from '../../lib/images';
import { safeImageUrl } from '../../lib/media';
import { useData } from '../../store/DataContext';
import { SafeImage } from '../../components/ui/SafeImage';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/States';

const FILTER_OPTIONS: ReadonlyArray<'All' | GalleryCategory> = ['All', ...GALLERY_CATEGORIES];

export function GalleryPage() {
  const { galleryItems } = useData();
  const [category, setCategory] = useState<'All' | GalleryCategory>('All');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const realItems = useMemo(
    () =>
      galleryItems
        .filter((item) => !item.isPlaceholder)
        .map((item) => ({ ...item, safeSrc: safeImageUrl(item.image) }))
        .filter((item): item is typeof item & { safeSrc: string } => Boolean(item.safeSrc)),
    [galleryItems]
  );

  const visibleItems = useMemo(() => {
    if (category === 'All') return realItems;
    return realItems.filter((item) => item.category === category);
  }, [realItems, category]);

  const photoItems = visibleItems;
  const selectedIndex = photoItems.findIndex((item) => item.id === selectedId);
  const selectedItem = selectedIndex >= 0 ? photoItems[selectedIndex] : null;

  const showPrev = () => {
    if (photoItems.length <= 1 || selectedIndex < 0) return;
    const prevIdx = (selectedIndex - 1 + photoItems.length) % photoItems.length;
    setSelectedId(photoItems[prevIdx].id);
  };

  const showNext = () => {
    if (photoItems.length <= 1 || selectedIndex < 0) return;
    const nextIdx = (selectedIndex + 1) % photoItems.length;
    setSelectedId(photoItems[nextIdx].id);
  };

  useEffect(() => {
    if (!selectedItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') showPrev();
      if (e.key === 'ArrowRight') showNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14 lg:px-10 lg:py-20">
      <div className="flex flex-col gap-6 border-b border-[#E3DDD0] pb-8">
        <div className="max-w-2xl">
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Gallery</p>
          <h1 className="mt-2 font-serif text-4xl font-medium text-[#163324] sm:text-5xl">
            Moments from the practice
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#4F5D53]">
            Explore yoga practice, group sessions, personal coaching, and wellness activities from
            Babita Fitness.
          </p>
        </div>

        {realItems.length > 0 && (
          <div className="inline-flex flex-wrap items-center gap-1 rounded-sm border border-[#DFD7C6] bg-[#F3EFE6] p-1 w-fit max-w-full">
            {FILTER_OPTIONS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setSelectedId(null);
                }}
                className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  category === cat
                    ? 'bg-[#FDFCF9] text-[#163324] shadow-[0_1px_2px_rgba(20,45,32,0.08)]'
                    : 'text-[#526056] hover:text-[#163324]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {visibleItems.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            title="Authentic studio photographs coming soon."
            description="Only genuine Babita Fitness class, practice, and event photographs will be published in this gallery."
          />
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item) => (
            <figure key={item.id} className="group flex flex-col">
              <button
                type="button"
                onClick={() => setSelectedId(item.id)}
                className="block w-full overflow-hidden rounded-sm border border-[#E3DDD0] bg-[#EAE4D7] text-left cursor-pointer"
                aria-label={`View ${item.title}`}
              >
                <div className="aspect-[4/3] overflow-hidden">
                  <SafeImage
                    src={item.safeSrc}
                    alt={item.title}
                    fallbackTitle={item.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
              </button>

              <figcaption className="mt-3">
                <p className="text-xs text-[#6B776E]">{item.category}</p>
                <h2 className="mt-0.5 font-serif text-lg font-medium text-[#163324]">{item.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-[#526056]">{item.caption}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedId(null)}
        title={selectedItem?.title ?? ''}
        description={selectedItem?.category}
        size="xl"
        footer={
          photoItems.length > 1 ? (
            <div className="flex w-full items-center justify-between">
              <span className="font-mono text-xs text-[#6B776E] tabular-nums">
                {selectedIndex + 1} / {photoItems.length}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                  onClick={showPrev}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                  onClick={showNext}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : undefined
        }
      >
        {selectedItem?.safeSrc && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-sm border border-[#E3DDD0] bg-[#EAE4D7]">
              <SafeImage
                src={selectedItem.safeSrc}
                alt={selectedItem.title}
                fallbackTitle={selectedItem.title}
                className="max-h-[62vh] w-full object-cover"
              />
            </div>
            <p className="text-sm leading-relaxed text-[#4F5D53]">{selectedItem.caption}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
