import React from 'react';
import { AlertCircle, Inbox, Loader2 } from 'lucide-react';
import { Button } from './Button';

export function LoadingState({ label = 'Loading records...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-[#1B3B2B]" aria-hidden="true" />
      <p className="mt-3 text-sm text-[#5D6B61]">{label}</p>
    </div>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-[#EAE4D7]" aria-busy="true" aria-label="Loading rows">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 py-3.5 px-4 animate-pulse">
          <div className="h-4 w-1/4 rounded-sm bg-[#EAE4D7]" />
          <div className="h-4 w-1/5 rounded-sm bg-[#F0EAE0]" />
          <div className="h-4 w-1/6 rounded-sm bg-[#EAE4D7]" />
          <div className="ml-auto h-4 w-16 rounded-sm bg-[#F0EAE0]" />
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="space-y-2 animate-pulse">
        <div className="h-3 w-24 rounded-sm bg-[#E3DDD0]" />
        <div className="h-8 w-64 max-w-full rounded-sm bg-[#E3DDD0]" />
        <div className="h-4 w-80 max-w-full rounded-sm bg-[#EFEAE0]" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="rounded-sm border border-[#E3DDD0] bg-[#FDFCF9] p-5 space-y-3 animate-pulse"
          >
            <div className="h-3 w-28 rounded-sm bg-[#EAE4D7]" />
            <div className="h-7 w-20 rounded-sm bg-[#E3DDD0]" />
            <div className="h-3 w-36 rounded-sm bg-[#F0EAE0]" />
          </div>
        ))}
      </div>

      <div className="rounded-sm border border-[#E3DDD0] bg-[#FDFCF9]">
        <div className="border-b border-[#EAE4D7] px-5 py-4 animate-pulse">
          <div className="h-5 w-44 rounded-sm bg-[#E3DDD0]" />
        </div>
        <SkeletonRows rows={5} />
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-sm border border-[#E3DDD0] bg-[#FDFCF9] py-14 px-6 text-center">
      <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-sm bg-[#EBF0EB] text-[#1B3B2B]">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <h3 className="font-serif text-lg font-medium text-[#163324]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#5D6B61]">{description}</p>
      {actionLabel && onAction && (
        <Button className="mt-5" onClick={onAction} size="sm">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load this section',
  message = 'Please try again in a moment.',
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-sm border border-[#E2C5C2] bg-[#FCF7F6] py-12 px-6 text-center"
    >
      <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-sm bg-[#F4E3E1] text-[#8F2D27]">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h3 className="font-serif text-lg font-medium text-[#5A1E1A]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#7A3530]">{message}</p>
      {onRetry && (
        <Button className="mt-5" variant="outline" size="sm" onClick={onRetry}>
          Try Again
        </Button>
      )}
    </div>
  );
}
