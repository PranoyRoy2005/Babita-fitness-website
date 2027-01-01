import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/format';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[#1B3B2B] text-[#FDFCF9] hover:bg-[#142D20] active:bg-[#102419] border border-transparent',
  secondary:
    'bg-[#EBF0EB] text-[#1B3B2B] hover:bg-[#DCE5DC] active:bg-[#CFDBCF] border border-transparent',
  outline:
    'bg-transparent text-[#1B3B2B] border border-[#CFC6B4] hover:border-[#1B3B2B] hover:bg-[#F3EFE6]',
  ghost:
    'bg-transparent text-[#3A473E] border border-transparent hover:bg-[#EFEAE0] hover:text-[#1C261F]',
  danger:
    'bg-[#8F2D27] text-[#FDFCF9] hover:bg-[#77241F] active:bg-[#611C18] border border-transparent',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs min-h-[34px] gap-1.5',
  md: 'px-5 py-2.5 text-sm min-h-[40px] gap-2',
  lg: 'px-7 py-3 text-sm min-h-[46px] gap-2',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      loading = false,
      disabled,
      leftIcon,
      rightIcon,
      children,
      type = 'button',
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={cn(
          'inline-flex items-center justify-center font-medium rounded-sm transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed',
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
        ) : (
          leftIcon && <span className="shrink-0">{leftIcon}</span>
        )}
        <span>{children}</span>
        {!loading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
      </button>
    );
  }
);

Button.displayName = 'Button';
