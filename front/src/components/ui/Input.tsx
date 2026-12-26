import React, { useId } from 'react';
import { cn } from '@/utils/cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  leftAddon?: React.ReactNode;
  rightAddon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, helperText, error, leftAddon, rightAddon, id, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const messageId = `${inputId}-message`;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-sm font-medium text-slate-800"
          >
            {label}
          </label>
        )}

        <div className="relative flex items-center">
          {leftAddon && (
            <div className="pointer-events-none absolute left-3 flex items-center text-slate-400">
              {leftAddon}
            </div>
          )}

          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error)}
            aria-describedby={error || helperText ? messageId : undefined}
            className={cn(
              'min-h-[44px] w-full rounded-control border bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:border-primary-500',
              'disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500',
              error ? 'border-rose-500 focus-visible:ring-rose-500 focus-visible:border-rose-500' : 'border-slate-300',
              leftAddon ? 'pl-10' : undefined,
              rightAddon ? 'pr-12' : undefined,
              className,
            )}
            {...props}
          />

          {rightAddon && (
            <div className="absolute right-1.5 flex items-center">
              {rightAddon}
            </div>
          )}
        </div>

        {(error || helperText) && (
          <p
            id={messageId}
            className={cn('text-xs', error ? 'text-rose-600 font-medium' : 'text-slate-500')}
          >
            {error ?? helperText}
          </p>
        )}
      </div>
    );
  },
);

Input.displayName = 'Input';
