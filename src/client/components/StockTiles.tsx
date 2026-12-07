import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Filament } from '../../shared/types';
import { formatWeight, isLowStock, LOW_STOCK_FRACTION, remainingFraction } from '../lib/format';

export function useCountUp(target: number) {
  const [value, setValue] = useState(target);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 1100);
      setValue(Math.round(target * (1 - Math.pow(2, -10 * t))));
      if (t < 1) frame = requestAnimationFrame(tick);
      else setValue(target);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

export type Tone = 'up' | 'warn' | 'down' | 'plain';
const pillTone: Record<Tone, string> = {
  up: 'bg-up-soft text-up',
  warn: 'bg-warn-soft text-warn',
  down: 'bg-down-soft text-down',
  plain: 'bg-well text-muted-foreground',
};

interface TileProps {
  variant: 'ink' | 'white' | 'light' | 'mid';
  label: string;
  figure: string;
  pill?: { tone: Tone; text: string };
  action?: { label: string; run: () => void };
  chart?: ReactNode;
  delay: number;
}

const surface = {
  ink: 'bg-ink text-subtle',
  white: 'bg-white text-ink shadow-pane',
  light: 'bg-tile-light text-ink',
  mid: 'bg-tile-mid text-ink',
};

export function Tile({ variant, label, figure, pill, action, chart, delay }: TileProps) {
  const dark = variant === 'ink';
  return (
    <article className={`flex min-w-0 flex-col rounded-2xl p-3.5 animate-land sm:min-h-[168px] sm:p-5 ${surface[variant]}`} style={{ animationDelay: `${delay}ms` }}>
      <div className="relative flex flex-1 items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className={`flex items-center gap-1.5 text-label font-semibold ${dark ? 'text-on-ink-muted' : 'text-muted-foreground'}`}>
            <span className={`size-1.5 rounded-full ${dark ? 'bg-emerald-400' : 'bg-ink/40'}`} aria-hidden="true" />{label}
          </h3>
          <p className="mt-2 text-[22px] leading-tight font-semibold tracking-tight tabular-nums sm:text-figure">{figure}</p>
          {pill && <span className={`mt-2 inline-flex rounded-full px-2 py-0.5 text-2xs font-semibold ${dark ? 'bg-white/12 text-on-ink-soft' : pillTone[pill.tone]}`}>{pill.text}</span>}
        </div>
        {chart && <div className="shrink-0 origin-top-right max-sm:absolute max-sm:top-3.5 max-sm:right-3.5 max-sm:scale-[0.62]" aria-hidden="true">{chart}</div>}
      </div>
      {action && (
        <div className={`mt-3 border-t border-dashed pt-2.5 sm:mt-4 sm:pt-3 ${dark ? 'border-white/20' : 'border-ink/18'}`}>
          <button type="button" onClick={action.run} className={`group inline-flex min-h-6 items-center gap-1 text-xs font-semibold underline decoration-1 underline-offset-4 ${dark ? 'text-subtle decoration-white/40' : 'text-ink decoration-ink/30'}`}>
            {action.label}<ArrowRight size={13} className="transition-transform duration-300 ease-expo group-hover:translate-x-0.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </article>
  );
}

function Bars({ values, dark }: { values: number[]; dark?: boolean }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex h-12 items-end gap-1">
      {values.map((value, index) => <span key={index} className={`w-2 rounded-full ${dark ? 'bg-white/70' : 'bg-ink/75'}`} style={{ height: `${Math.max(10, (value / max) * 100)}%` }} />)}
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <Bars values={values.length ? values : [1]} />;
  const w = 84;
  const h = 44;
  const points = values.map((value, index) => `${(index / (values.length - 1)) * w},${h - 4 - value * (h - 8)}`);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <polyline points={`0,${h} ${points.join(' ')} ${w},${h}`} fill="rgb(17 17 17 / 0.06)" stroke="none" />
      <polyline points={points.join(' ')} fill="none" stroke="#121212" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Ring({ fraction, tone }: { fraction: number; tone: string }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  return (
    <svg width="52" height="52" viewBox="0 0 52 52" className="-rotate-90">
      <circle cx="26" cy="26" r={r} fill="none" stroke="rgb(17 17 17 / 0.1)" strokeWidth="6" />
      <circle cx="26" cy="26" r={r} fill="none" stroke={tone} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${c * fraction} ${c}`} className="transition-[stroke-dasharray] duration-1000 ease-expo" />
    </svg>
  );
}

interface StockTilesProps {
  filaments: Filament[];
  onShowAll: () => void;
  onShowLow: () => void;
  onSortByRemaining: () => void;
  onFilterMaterial: (material: string) => void;
}

export function StockTiles({ filaments, onShowAll, onShowLow, onSortByRemaining, onFilterMaterial }: StockTilesProps) {
  const totalSpools = filaments.reduce((sum, f) => sum + f.quantity, 0);
  const totalRemaining = filaments.reduce((sum, f) => sum + f.remainingWeightG * f.quantity, 0);
  const low = filaments.filter(isLowStock).length;
  const weekAgo = Date.now() - 7 * 86_400_000;
  const added = filaments.filter((f) => Date.parse(f.createdAt) >= weekAgo).reduce((sum, f) => sum + f.quantity, 0);
  const fractions = filaments.map(remainingFraction).sort((a, b) => b - a);
  const average = fractions.length ? fractions.reduce((sum, f) => sum + f, 0) / fractions.length : 0;
  const materials = Object.entries(filaments.reduce<Record<string, number>>((acc, f) => ({ ...acc, [f.material]: (acc[f.material] ?? 0) + f.quantity }), {})).sort((a, b) => b[1] - a[1]);
  const top = materials[0]?.[0];
  const spools = useCountUp(totalSpools);
  const grams = useCountUp(totalRemaining);
  const lowShown = useCountUp(low);
  const kinds = useCountUp(materials.length);

  return (
    <section aria-label="Stock summary" className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
      <Tile variant="ink" delay={0} label="Total spools" figure={String(spools)}
        pill={{ tone: 'up', text: added ? `+${added} this week` : 'None added this week' }}
        action={{ label: 'See all spools', run: onShowAll }}
        chart={<Bars dark values={fractions.slice(0, 7).map((f) => f + 0.05)} />} />
      <Tile variant="white" delay={70} label="Remaining stock" figure={formatWeight(grams)}
        pill={{ tone: average <= LOW_STOCK_FRACTION ? 'warn' : 'plain', text: `${Math.round(average * 100)}% left avg` }}
        action={{ label: 'See least left first', run: onSortByRemaining }}
        chart={<Sparkline values={fractions.slice(0, 12)} />} />
      <Tile variant="light" delay={140} label="Low spools" figure={String(lowShown)}
        pill={low ? { tone: 'warn', text: `≤${LOW_STOCK_FRACTION * 100}% left` } : { tone: 'up', text: 'All stocked' }}
        action={low ? { label: 'See low spools', run: onShowLow } : undefined}
        chart={<Ring fraction={filaments.length ? low / filaments.length : 0} tone={low ? '#85580a' : '#22735c'} />} />
      <Tile variant="mid" delay={210} label="Materials" figure={String(kinds)}
        pill={top ? { tone: 'plain', text: `Mostly ${top}` } : undefined}
        action={top ? { label: `See ${top} only`, run: () => onFilterMaterial(top) } : undefined}
        chart={<Bars values={materials.slice(0, 6).map(([, count]) => count)} />} />
    </section>
  );
}
