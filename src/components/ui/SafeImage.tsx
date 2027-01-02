import { useEffect, useState } from 'react';
import { Flower2 } from 'lucide-react';
import { cn } from '../../lib/format';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
}

export function SafeImage({
  src,
  alt,
  className,
  fallbackTitle,
  loading = 'lazy',
  fetchPriority,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center bg-gradient-to-br from-[#EBF0EB] via-[#F3EFE6] to-[#E5DDD0] p-6 text-center text-[#3A5243]',
          className
        )}
        role="img"
        aria-label={alt}
      >
        <Flower2 className="h-7 w-7 opacity-60" strokeWidth={1.5} />
        <p className="mt-2 font-serif text-sm font-medium">{fallbackTitle ?? alt}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      className={cn(
        'block object-cover transition-opacity duration-300',
        loaded ? 'opacity-100' : 'opacity-90',
        className
      )}
    />
  );
}
