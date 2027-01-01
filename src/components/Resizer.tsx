import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useI18n } from '../game/store';

export interface ResizerProps {
  side: 'left' | 'right';
  /** Current width of the panel controlled by this handle, in pixels. */
  value: number;
  min: number;
  max: number;
  label: string;
  /** Called continuously while dragging with the pointer's clientX. */
  onDrag: (clientX: number) => void;
  /** Called for keyboard adjustments / Home / End with the requested width. */
  onChange: (width: number) => void;
  /** Called on double-click or Enter to restore the default width. */
  onReset: () => void;
  onDraggingChange: (dragging: boolean) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function Resizer({
  side,
  value,
  min,
  max,
  label,
  onDrag,
  onChange,
  onReset,
  onDraggingChange,
}: ResizerProps) {
  const { t } = useI18n();
  const dragRef = useRef<{ pointerId: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const draggingChangeRef = useRef(onDraggingChange);
  draggingChangeRef.current = onDraggingChange;

  useEffect(() => {
    return () => {
      if (dragRef.current) {
        dragRef.current = null;
        draggingChangeRef.current(false);
      }
    };
  }, []);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    dragRef.current = { pointerId: event.pointerId };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture is best-effort */
    }
    setDragging(true);
    onDraggingChange(true);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) return;
    onDrag(event.clientX);
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      /* ignore */
    }
    setDragging(false);
    onDraggingChange(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const { key } = event;
    const step = event.shiftKey ? 32 : 16;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter'].includes(key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (key === 'Enter') {
      onReset();
      return;
    }
    let next = value;
    if (key === 'Home') next = min;
    else if (key === 'End') next = max;
    else if (key === 'ArrowLeft') next = side === 'left' ? value - step : value + step;
    else if (key === 'ArrowRight') next = side === 'left' ? value + step : value - step;
    onChange(clamp(next, min, max));
  };

  const classes = ['resizer', `resizer-${side}`, dragging ? 'dragging' : ''].filter(Boolean).join(' ');

  return (
    <div
      className={classes}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={Math.round(min)}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(value)}
      tabIndex={0}
      title={t('resizer.title')}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={(event) => {
        if (dragRef.current && dragRef.current.pointerId === event.pointerId) {
          dragRef.current = null;
          setDragging(false);
          onDraggingChange(false);
        }
      }}
      onDoubleClick={(event) => {
        event.preventDefault();
        onReset();
      }}
      onKeyDown={handleKeyDown}
    >
      <span className="grip" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}
