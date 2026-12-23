'use client';

import { Button as BaseButton } from '@base-ui/react/button';
import type { ComponentProps } from 'react';
import { cn } from './cn';

const VARIANTS = {
  primary: 'bg-accent text-on-accent hover:bg-accent/90',
  secondary: 'border border-line bg-card text-ink hover:border-ink-muted',
  quiet: 'text-ink-muted hover:bg-line/40 hover:text-ink',
  danger: 'bg-danger text-on-accent hover:bg-danger/90',
};

const SIZES = {
  default: 'h-11 px-5',
  small: 'h-9 px-3 text-sm pointer-coarse:h-11',
  /** For a single icon; needs an `aria-label`. */
  icon: 'size-11',
};

export interface ButtonProps extends Omit<
  ComponentProps<typeof BaseButton>,
  'className'
> {
  readonly variant?: keyof typeof VARIANTS;
  readonly size?: keyof typeof SIZES;
  readonly className?: string;
}

export function Button({
  variant = 'secondary',
  size = 'default',
  className,
  ...props
}: ButtonProps) {
  return (
    <BaseButton
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-semibold select-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        'data-disabled:cursor-not-allowed data-disabled:opacity-50',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    />
  );
}
