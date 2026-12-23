import { Plus } from 'lucide-react';
import { cn } from '@/ui';

export function AddButton({
  text,
  label,
  showsText,
  takesFocus,
  onBlur,
  onClick,
  className,
}: {
  readonly text: string;
  /** The accessible name; contains the text. */
  readonly label: string;
  readonly showsText: boolean;
  /** When it returns after its input has closed. */
  readonly takesFocus: boolean;
  readonly onBlur: () => void;
  readonly onClick: () => void;
  readonly className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      autoFocus={takesFocus}
      // Keeps the focus in an open input until the click, because closing it
      // earlier could move this button away from the pointer.
      onMouseDown={event => event.preventDefault()}
      onBlur={onBlur}
      onClick={onClick}
      className={cn(
        'relative flex h-7 items-center justify-center gap-1 rounded-full border border-accent bg-card text-sm font-semibold whitespace-nowrap text-accent select-none',
        'hover:bg-accent hover:text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        // A larger area to tap than to see.
        'before:absolute before:-inset-1.5 pointer-coarse:before:-inset-2.25',
        showsText ? 'pr-2.5 pl-1.5' : 'w-7',
        className
      )}
    >
      <Plus aria-hidden className="size-4" />
      {showsText && text}
    </button>
  );
}
