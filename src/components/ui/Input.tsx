import React from 'react';
import { cn } from '../../lib/format';

interface FieldWrapperProps {
  id?: string;
  label?: string;
  error?: string;
  helper?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}

function FieldWrapper({ id, label, error, helper, required, children, className }: FieldWrapperProps) {
  return (
    <div className={cn('w-full space-y-1.5', className)}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-medium tracking-wide text-[#3A473E]"
        >
          {label}
          {required && <span className="ml-0.5 text-[#8F2D27]">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="text-xs text-[#8F2D27]">
          {error}
        </p>
      ) : helper ? (
        <p className="text-xs text-[#5D6B61]">{helper}</p>
      ) : null}
    </div>
  );
}

const baseFieldClass =
  'w-full rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] px-3.5 py-2.5 text-sm text-[#1C261F] placeholder:text-[#8A948D] transition-colors duration-150 focus:border-[#1B3B2B] focus:outline-none focus:ring-1 focus:ring-[#1B3B2B]/20 disabled:bg-[#F3EFE6] disabled:text-[#7C8980] disabled:cursor-not-allowed';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helper?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ id, label, error, helper, required, className, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    return (
      <FieldWrapper id={inputId} label={label} error={error} helper={helper} required={required}>
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          className={cn(
            baseFieldClass,
            'min-h-[42px]',
            error && 'border-[#8F2D27] focus:border-[#8F2D27] focus:ring-[#8F2D27]/20',
            className
          )}
          {...props}
        />
      </FieldWrapper>
    );
  }
);
Input.displayName = 'Input';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helper?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ id, label, error, helper, required, className, rows = 4, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    return (
      <FieldWrapper id={inputId} label={label} error={error} helper={helper} required={required}>
        <textarea
          ref={ref}
          id={inputId}
          rows={rows}
          aria-invalid={Boolean(error)}
          className={cn(
            baseFieldClass,
            'resize-y leading-relaxed',
            error && 'border-[#8F2D27] focus:border-[#8F2D27] focus:ring-[#8F2D27]/20',
            className
          )}
          {...props}
        />
      </FieldWrapper>
    );
  }
);
Textarea.displayName = 'Textarea';

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helper?: string;
  options: SelectOption[];
  placeholder?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ id, label, error, helper, required, options, placeholder, className, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    return (
      <FieldWrapper id={inputId} label={label} error={error} helper={helper} required={required}>
        <select
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          className={cn(
            baseFieldClass,
            'min-h-[42px] cursor-pointer pr-8',
            error && 'border-[#8F2D27] focus:border-[#8F2D27] focus:ring-[#8F2D27]/20',
            className
          )}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </FieldWrapper>
    );
  }
);
Select.displayName = 'Select';
