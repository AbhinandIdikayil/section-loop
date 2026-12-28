import { useEffect, useRef, useState } from 'preact/hooks';
import type { Region, Settings } from './storage';
import { formatTime } from './youtube-dom';

export interface PanelProps {
  videoId: string;
  region: Region | null;
  looping: boolean;
  settings: Settings;
  duration: number;
  getCurrentTime: () => number;
  onSetA: () => void;
  onSetB: () => void;
  onToggleLoop: () => void;
  onClear: () => void;
  onRegionChange: (region: Region) => void;
  onRateChange: (rate: number) => void;
  onToggleHideSuggestions: () => void;
  onToggleHideComments: () => void;
}

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

export function Panel(props: PanelProps) {
  const {
    region,
    looping,
    settings,
    duration,
    getCurrentTime,
    onSetA,
    onSetB,
    onToggleLoop,
    onClear,
    onRegionChange,
    onRateChange,
    onToggleHideSuggestions,
    onToggleHideComments,
  } = props;

  const [currentTime, setCurrentTime] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);
  const dragHandle = useRef<'a' | 'b' | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setCurrentTime(getCurrentTime()), 200);
    return () => window.clearInterval(id);
  }, [getCurrentTime]);

  const timeToFraction = (t: number) =>
    duration > 0 ? Math.min(1, Math.max(0, t / duration)) : 0;

  const fractionToTime = (f: number) => Math.min(Math.max(f, 0), 1) * duration;

  const timeFromPointer = (event: PointerEvent): number => {
    const bar = barRef.current;
    if (!bar) return 0;
    const rect = bar.getBoundingClientRect();
    const f = (event.clientX - rect.left) / rect.width;
    return fractionToTime(f);
  };

  const startDrag = (handle: 'a' | 'b') => (event: PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    dragHandle.current = handle;
    const move = (e: PointerEvent) => {
      const t = timeFromPointer(e);
      const current = region ?? { a: 0, b: duration };
      if (dragHandle.current === 'a') {
        onRegionChange({ a: Math.min(t, current.b - 0.1), b: current.b });
      } else {
        onRegionChange({ a: current.a, b: Math.max(t, current.a + 0.1) });
      }
    };
    const up = () => {
      dragHandle.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const onBarPointerDown = (event: PointerEvent) => {
    if (!duration) return;
    const t = timeFromPointer(event);
    const current = region ?? { a: 0, b: duration };
    // Move the nearer handle to the click position.
    const target = Math.abs(t - current.a) <= Math.abs(t - current.b) ? 'a' : 'b';
    if (target === 'a') onRegionChange({ a: Math.min(t, current.b - 0.1), b: current.b });
    else onRegionChange({ a: current.a, b: Math.max(t, current.a + 0.1) });
    startDrag(target)(event);
  };

  const aFrac = region ? timeToFraction(region.a) : 0;
  const bFrac = region ? timeToFraction(region.b) : 0;
  const playFrac = timeToFraction(currentTime);

  return (
    <div class="sectionloop-panel" role="region" aria-label="SectionLoop controls">
      <div class="sl-row sl-row-top">
        <div class="sl-group sl-ab">
          <button type="button" class="sl-btn sl-set" onClick={onSetA} title="Set loop start at current time">
            A <span class="sl-time">{region ? formatTime(region.a) : '--:--'}</span>
          </button>
          <button type="button" class="sl-btn sl-set" onClick={onSetB} title="Set loop end at current time">
            B <span class="sl-time">{region ? formatTime(region.b) : '--:--'}</span>
          </button>
        </div>

        <button
          type="button"
          class={`sl-btn sl-loop ${looping ? 'sl-on' : ''}`}
          onClick={onToggleLoop}
          disabled={!region}
          aria-pressed={looping}
          title={region ? 'Toggle looping the region' : 'Set A and B first'}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z" fill="currentColor" />
          </svg>
          Loop
        </button>

        <button type="button" class="sl-btn sl-clear" onClick={onClear} disabled={!region} title="Clear the saved region">
          Clear
        </button>

        <div class="sl-group sl-rates" role="group" aria-label="Playback speed">
          {RATES.map((r) => (
            <button
              key={r}
              type="button"
              class={`sl-rate ${settings.rate === r ? 'sl-on' : ''}`}
              onClick={() => onRateChange(r)}
            >
              {r}×
            </button>
          ))}
        </div>

        <div class="sl-group sl-hides">
          <button
            type="button"
            class={`sl-btn sl-toggle ${settings.hideSuggestions ? 'sl-on' : ''}`}
            onClick={onToggleHideSuggestions}
            aria-pressed={settings.hideSuggestions}
            title="Hide the suggestions rail"
          >
            Hide suggestions
          </button>
          <button
            type="button"
            class={`sl-btn sl-toggle ${settings.hideComments ? 'sl-on' : ''}`}
            onClick={onToggleHideComments}
            aria-pressed={settings.hideComments}
            title="Hide comments"
          >
            Hide comments
          </button>
        </div>
      </div>

      <div class="sl-row sl-row-bottom">
        <span class="sl-endpoint">{formatTime(0)}</span>
        <div
          class="sl-bar"
          ref={barRef}
          onPointerDown={onBarPointerDown}
          role="slider"
          aria-label="Loop region"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
        >
          <div class="sl-bar-track" />
          {region && (
            <div
              class="sl-bar-region"
              style={{ left: `${aFrac * 100}%`, width: `${Math.max(0, (bFrac - aFrac) * 100)}%` }}
            />
          )}
          <div class="sl-bar-playhead" style={{ left: `${playFrac * 100}%` }} />
          {region && (
            <>
              <div
                class="sl-handle sl-handle-a"
                style={{ left: `${aFrac * 100}%` }}
                onPointerDown={startDrag('a')}
                role="presentation"
              />
              <div
                class="sl-handle sl-handle-b"
                style={{ left: `${bFrac * 100}%` }}
                onPointerDown={startDrag('b')}
                role="presentation"
              />
            </>
          )}
        </div>
        <span class="sl-endpoint">{duration > 0 ? formatTime(duration) : '--:--'}</span>
      </div>
    </div>
  );
}
