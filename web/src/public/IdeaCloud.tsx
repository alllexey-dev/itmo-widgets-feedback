import { useEffect, useRef, useState, type CSSProperties } from 'react';

import type { Idea } from '../lib/api';
import { IdeaCard } from './IdeaCard';

/** Narrower than this, the lanes beside the form are too thin for cards and the strip takes over. */
export const CLOUD_MIN_WIDTH = 1180;

const CENTER = 660;
const TOP = 96;
const ROTATE_EVERY = 8000;
const LEAVE_MS = 250;
// Fixed per-slot variety, so the layout is calm and the same on every visit.
const jitter = [
  { x: 0.15, y: 0.1, tilt: -2.5, depth: 1.2, drift: 11 },
  { x: 0.7, y: 0.3, tilt: 2, depth: 0.8, drift: 13 },
  { x: 0.75, y: 0.45, tilt: 1.5, depth: 1, drift: 12 },
  { x: 0.2, y: 0.15, tilt: -1.5, depth: 1.4, drift: 10 },
  { x: 0.05, y: 0.35, tilt: 2.5, depth: 0.9, drift: 14 },
  { x: 0.55, y: 0.05, tilt: -2, depth: 1.1, drift: 12.5 },
  { x: 0.4, y: 0.4, tilt: -1, depth: 1.3, drift: 11.5 },
  { x: 0.6, y: 0.2, tilt: 1, depth: 0.7, drift: 13.5 },
];

const matches = (query: string) => typeof matchMedia === 'function' && matchMedia(query).matches;

function useViewport() {
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  useEffect(() => {
    const resize = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  return size;
}

/**
 * Published ideas drift in the free space on both sides of the form. When there are more ideas than
 * places, one card at a time gives its place to the next idea. Hovering, focusing or an open dialog
 * (`isPaused`) stops the rotation; the pointer adds a slight parallax. The page shows it only from
 * `CLOUD_MIN_WIDTH`.
 */
export function IdeaCloud({ items, isPaused, onOpen }: { items: Idea[]; isPaused: boolean; onOpen: (id: number) => void }) {
  const { width, height } = useViewport();
  const [shown, setShown] = useState<number[]>([]);
  // The card that has just given its place, per slot, while it fades out.
  const [leaving, setLeaving] = useState<Record<number, number>>({});
  const [held, setHeld] = useState<ReadonlySet<number>>(new Set());
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const cursor = useRef(0);
  const nextSlot = useRef(0);
  const [reduced] = useState(() => matches('(prefers-reduced-motion: reduce)'));
  const [fine] = useState(() => matches('(hover: hover) and (pointer: fine)'));

  const lane = (width - CENTER) / 2;
  const cardWidth = Math.round(Math.min(300, Math.max(220, lane - 72)));
  const perSide = Math.max(1, Math.min(4, Math.floor((height - TOP - 24) / 220)));
  const capacity = Math.min(items.length, perSide * 2);

  // Keep the cards that are still published, fill free places with the best-supported ideas.
  const ids = items.map((i) => i.id).join();
  useEffect(() => {
    setShown((current) => {
      const published = new Set(items.map((i) => i.id));
      const kept = current.filter((id) => published.has(id)).slice(0, capacity);
      for (const it of items) {
        if (kept.length >= capacity) break;
        if (!kept.includes(it.id)) kept.push(it.id);
      }
      return kept.join() === current.join() ? current : kept;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a vote changes `items`, not the set of ideas
  }, [ids, capacity]);

  const state = useRef({ items, shown, held });
  state.current = { items, shown, held };

  useEffect(() => {
    if (isPaused || reduced || items.length <= capacity) return;
    const timer = setInterval(() => {
      const { items: all, shown: now, held: hovered } = state.current;
      if (document.hidden || hovered.size > 0 || now.length === 0) return;
      const waiting = all.filter((i) => !now.includes(i.id));
      if (waiting.length === 0) return;
      const slot = nextSlot.current++ % now.length;
      const incoming = waiting[cursor.current++ % waiting.length];
      const outgoing = now[slot];
      setLeaving((l) => ({ ...l, [slot]: outgoing }));
      setTimeout(() => setLeaving((l) => (l[slot] === outgoing ? Object.fromEntries(Object.entries(l).filter(([k]) => Number(k) !== slot)) : l)), LEAVE_MS);
      setShown(now.map((id, i) => (i === slot ? incoming.id : id)));
    }, ROTATE_EVERY);
    return () => clearInterval(timer);
  }, [isPaused, reduced, items.length, capacity]);

  useEffect(() => {
    if (!fine || reduced) return;
    const track = (e: PointerEvent) => setPointer({ x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 });
    window.addEventListener('pointermove', track);
    return () => window.removeEventListener('pointermove', track);
  }, [fine, reduced]);

  function hold(slot: number, on: boolean) {
    setHeld((current) => {
      const next = new Set(current);
      if (on) next.add(slot);
      else next.delete(slot);
      return next;
    });
  }

  function place(slot: number) {
    const side = slot % 2;
    const row = Math.floor(slot / 2);
    const j = jitter[slot % jitter.length];
    const rowHeight = (height - TOP - 24) / perSide;
    const room = Math.max(0, lane - cardWidth - 48);
    const x = side === 0 ? 24 + room * j.x : width - lane + 24 + room * (1 - j.x);
    const y = TOP + row * rowHeight + Math.max(0, rowHeight - 200) * j.y;
    return { ...j, x, y };
  }

  const byId = (id: number) => items.find((i) => i.id === id);
  const topId = items[0]?.id;

  return (
    <section className="fb-cloud" aria-label="Идеи пользователей">
      {shown.map((id, slot) => {
        const it = byId(id);
        if (!it) return null;
        const p = place(slot);
        const gone = leaving[slot] === undefined ? undefined : byId(leaving[slot]);
        // Position and the per-slot motion are computed per frame, so they are set as CSSOM styles
        // (allowed by the CSP, unlike style sheets).
        const motion = { '--fb-tilt': `${p.tilt}deg`, '--fb-drift': `${p.drift}s`, '--fb-delay': `${-slot * 1.7}s` } as CSSProperties;
        return (
          <div
            key={slot}
            className="fb-cloud-slot"
            style={{ width: cardWidth, transform: `translate(${p.x - pointer.x * p.depth * 14}px, ${p.y - pointer.y * p.depth * 10}px)` }}
            onPointerEnter={() => hold(slot, true)}
            onPointerLeave={() => hold(slot, false)}
            onFocus={() => hold(slot, true)}
            onBlur={() => hold(slot, false)}
          >
            {gone ? (
              <div key={`out-${gone.id}`} className="fb-cloud-float" data-leaving="true" style={motion} aria-hidden="true" inert>
                <IdeaCard idea={gone} isTop={gone.id === topId && gone.ups > 0} isFloating onOpen={() => {}} />
              </div>
            ) : null}
            <div key={id} className="fb-cloud-float" data-entering={!reduced || undefined} style={motion}>
              <IdeaCard idea={it} isTop={it.id === topId && it.ups > 0} isFloating onOpen={() => onOpen(it.id)} />
            </div>
          </div>
        );
      })}
    </section>
  );
}
