import { useLayoutEffect, useRef, useState } from 'react';
import { routeHref } from '../lib/route';
import { Button } from './ui/button';
import { Barcode, Camera, CircleUserRound, Disc3, FileSpreadsheet, MapPin, PenLine, Plus, Printer, ScanLine, Settings2 } from 'lucide-react';

export type WorkshopSection = 'filaments' | 'locations' | 'printers';

const sections = [
  { id: 'filaments', label: 'Filament', icon: Disc3 },
  { id: 'locations', label: 'Locations', icon: MapPin },
  { id: 'printers', label: 'Printers', icon: Printer },
] as const;

interface WorkshopNavigationProps {
  section: WorkshopSection;
  spoolCount: number;
  overdueCount: number;
  onNavigate: (section: WorkshopSection) => void;
  onManual: () => void;
  onPhoto: () => void;
  onBarcode: () => void;
  onImport: () => void;
  onVisionSettings?: () => void;
  accountInitial?: string | null;
  accountLabel?: string;
  onAccount?: () => void;
}

const dockButton = 'group relative grid size-11 place-items-center rounded-full text-subtle transition-colors duration-200 hover:bg-white/12 focus-visible:outline-subtle';
const tooltip = 'pointer-events-none absolute left-full top-1/2 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-subtle opacity-0 shadow-float transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 lg:block';

function SectionTabs({ section, spoolCount, overdueCount, onNavigate, className }: Pick<WorkshopNavigationProps, 'section' | 'spoolCount' | 'overdueCount' | 'onNavigate'> & { className: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);

  useLayoutEffect(() => {
    const element = track.current;
    if (!element) return;
    const measure = () => {
      const active = element.querySelector<HTMLElement>('[aria-current="page"]');
      setPill(active ? { x: active.offsetLeft, w: active.offsetWidth } : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [section, spoolCount, overdueCount]);

  const badge = (id: WorkshopSection) => {
    const count = id === 'filaments' ? spoolCount : id === 'printers' ? overdueCount : 0;
    if (!count) return null;
    const active = section === id;
    const tone = id === 'printers' ? (active ? 'bg-down-soft text-down' : 'bg-down text-white') : active ? 'bg-white/18 text-subtle' : 'bg-well text-muted-foreground';
    return <span className={`min-w-5 rounded-full px-1.5 text-center text-2xs font-semibold leading-5 tabular-nums ${tone}`} aria-label={id === 'printers' ? `${count} overdue` : `${count} spools`}>{count}</span>;
  };

  return (
    <nav aria-label="Workshop" className={className}>
      <div ref={track} className="glass relative flex rounded-full p-1">
        {pill && <span aria-hidden="true" className="absolute top-1 bottom-1 left-0 rounded-full bg-ink shadow-pill-ink transition-[transform,width] duration-500 ease-expo" style={{ width: pill.w, transform: `translateX(${pill.x}px)` }} />}
        {sections.map(({ id, label, icon: Icon }) => (
          <a key={id} href={routeHref(id)} aria-current={section === id ? 'page' : undefined} onClick={() => onNavigate(id)}
            className={`relative z-10 flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-semibold sm:gap-2 sm:px-4 transition-colors duration-300 ${section === id ? 'text-subtle' : 'text-muted-foreground hover:text-ink'}`}>
            <Icon size={16} className="shrink-0 max-[400px]:hidden" aria-hidden="true" />{label}{badge(id)}
          </a>
        ))}
      </div>
    </nav>
  );
}

export function WorkshopNavigation({ section, spoolCount, overdueCount, onNavigate, onManual, onPhoto, onBarcode, onImport, onVisionSettings, accountInitial, accountLabel = 'Account', onAccount }: WorkshopNavigationProps) {
  const intake = useRef<HTMLDetailsElement>(null);
  const actions = [
    { label: 'Enter details manually', icon: PenLine, run: onManual },
    { label: 'Take or upload a photo', icon: Camera, run: onPhoto },
    { label: 'Look up a barcode', icon: Barcode, run: onBarcode },
    { label: 'Import a list', icon: FileSpreadsheet, run: onImport },
  ];
  const tabs = { section, spoolCount, overdueCount, onNavigate };

  return (
    <>
      <header className="sticky top-0 z-30 bg-canvas/72 backdrop-blur-xl">
        <div className="mx-auto flex min-h-[72px] max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6 lg:pl-28 lg:pr-8">
          <a href={routeHref('filaments')} onClick={() => onNavigate('filaments')} className="flex min-w-0 items-center gap-3 rounded-lg">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-ink text-subtle"><svg viewBox="0 0 256 256" className="size-[22px]" fill="currentColor" fillRule="evenodd" aria-hidden="true"><path d="M22 83 Q22 68 37 68 H158 L185 41 H212 Q234 41 234 63 V173 Q234 188 219 188 H98 L71 215 H43 Q22 215 22 193 Z" /></svg></span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[15px] font-semibold tracking-tight text-ink">Layerhouse</span>
              <span className="block truncate text-xs text-faint">Filament, places and printers</span>
            </span>
          </a>
          <SectionTabs {...tabs} className="hidden md:block" />
          <div className="flex items-center justify-end gap-1 lg:w-[188px]">
            {onVisionSettings && <Button variant="ghost" size="icon" aria-label="AI vision settings" onPress={onVisionSettings}><Settings2 aria-hidden="true" /></Button>}
            {onAccount && <Button variant="ghost" size="icon" aria-label={accountLabel} onPress={onAccount}>
              {accountInitial
                ? <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-ink text-sm font-semibold text-subtle">{accountInitial}</span>
                : <CircleUserRound aria-hidden="true" />}
            </Button>}
          </div>
        </div>
        <SectionTabs {...tabs} className="px-4 pb-3 md:hidden" />
      </header>

      <div className="fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex justify-center lg:inset-x-auto lg:inset-y-0 lg:left-5 lg:items-center">
        <div role="toolbar" aria-label="Quick actions" aria-orientation="horizontal" className="flex items-center gap-1 rounded-full bg-ink p-1.5 shadow-float lg:flex-col">
          <details ref={intake} className="relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }} onKeyDown={(event) => {
            if (event.key === 'Escape' && event.currentTarget.open) {
              event.currentTarget.open = false;
              event.currentTarget.querySelector('summary')?.focus();
            }
          }}>
            <summary className="group relative grid size-11 cursor-pointer list-none place-items-center rounded-full bg-subtle text-ink transition-transform duration-200 hover:scale-105 focus-visible:outline-subtle [&::-webkit-details-marker]:hidden">
              <Plus size={20} strokeWidth={2.4} aria-hidden="true" /><span className="sr-only">Add spool</span>
              <span className={tooltip} aria-hidden="true">Add spool</span>
            </summary>
            <div className="absolute bottom-full left-1/2 mb-4 w-64 -translate-x-1/2 rounded-dock bg-surface p-1.5 shadow-float animate-rise lg:bottom-auto lg:left-full lg:top-1/2 lg:mb-0 lg:ml-5 lg:translate-x-0 lg:-translate-y-1/2">
              <p className="px-3 pt-2 pb-1 text-2xs font-semibold tracking-wide text-faint uppercase">Add spool</p>
              {actions.map(({ label, icon: Icon, run }) => <button key={label} type="button" onClick={() => {
                intake.current?.querySelector('summary')?.focus();
                if (intake.current) intake.current.open = false;
                run();
              }} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-ink hover:bg-well"><span className="grid size-8 place-items-center rounded-full bg-well"><Icon size={16} aria-hidden="true" /></span>{label}</button>)}
            </div>
          </details>
          <span className="mx-1 h-6 w-px bg-white/15 lg:mx-0 lg:my-1 lg:h-px lg:w-6" aria-hidden="true" />
          <button type="button" className={dockButton} aria-label="Photo of a spool" onClick={onPhoto}><Camera size={19} aria-hidden="true" /><span className={tooltip} aria-hidden="true">Photo of a spool</span></button>
          <button type="button" className={dockButton} aria-label="Scan a label or barcode" onClick={onBarcode}><ScanLine size={19} aria-hidden="true" /><span className={tooltip} aria-hidden="true">Scan a label or barcode</span></button>
          <button type="button" className={dockButton} aria-label="Import a spreadsheet" onClick={onImport}><FileSpreadsheet size={19} aria-hidden="true" /><span className={tooltip} aria-hidden="true">Import a spreadsheet</span></button>
        </div>
      </div>
    </>
  );
}
