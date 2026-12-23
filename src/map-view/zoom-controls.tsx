import { Maximize, Minus, Plus, type LucideIcon } from 'lucide-react';

export function ZoomControls({
  onZoomIn,
  onZoomOut,
  onFit,
}: {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
}) {
  return (
    <div
      role="group"
      aria-label="Zoom"
      className="flex overflow-hidden rounded-lg border border-line bg-card"
    >
      <ZoomButton label="Zoom out" icon={Minus} onClick={onZoomOut} />
      <ZoomButton label="Zoom in" icon={Plus} onClick={onZoomIn} />
      <ZoomButton label="Show whole map" icon={Maximize} onClick={onFit} />
    </div>
  );
}

function ZoomButton({
  label,
  icon: Icon,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-10 place-items-center text-ink-muted hover:bg-paper hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent pointer-coarse:size-11"
    >
      <Icon aria-hidden className="size-4" />
    </button>
  );
}
