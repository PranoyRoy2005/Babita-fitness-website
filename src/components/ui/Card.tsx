import React from 'react';
import { cn } from '../../lib/format';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  tone?: 'white' | 'cream' | 'sage' | 'forest';
}

const paddingMap = {
  none: '',
  sm: 'p-4',
  md: 'p-4 sm:p-6',
  lg: 'p-5 sm:p-8',
};

const toneMap = {
  white: 'bg-[#FDFCF9] border border-[#E3DDD0] text-[#1C261F]',
  cream: 'bg-[#F5F1E8] border border-[#E3DDD0] text-[#1C261F]',
  sage: 'bg-[#EBF0EB] border border-[#D4DFD4] text-[#1B3B2B]',
  forest: 'bg-[#1B3B2B] border border-[#1B3B2B] text-[#FDFCF9]',
};

export function Card({
  className,
  padding = 'md',
  tone = 'white',
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={cn('min-w-0 rounded-sm', toneMap[tone], paddingMap[padding], className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4 pb-4 border-b border-[#EAE4D7]', className)}>
      {children}
    </div>
  );
}

export function CardTitle({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <h3 className={cn('font-serif text-lg font-medium text-[#163324]', className)}>
      {children}
    </h3>
  );
}

export function CardDescription({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <p className={cn('text-sm text-[#5D6B61] mt-1 leading-relaxed', className)}>
      {children}
    </p>
  );
}
