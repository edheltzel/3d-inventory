import { useRef } from 'react';
import { routeHref } from '../lib/route';
import { Barcode, Camera, Disc3, FileSpreadsheet, MapPin, Menu, Plus, Printer, X } from 'lucide-react';

export type WorkshopSection = 'filaments' | 'locations' | 'printers';

const sections = [
  { id: 'filaments', label: 'Filament', icon: Disc3 },
  { id: 'locations', label: 'Storage locations', icon: MapPin },
  { id: 'printers', label: 'Printers', icon: Printer },
] as const;

interface WorkshopNavigationProps {
  section: WorkshopSection;
  onNavigate: (section: WorkshopSection) => void;
  onManual: () => void;
  onPhoto: () => void;
  onBarcode: () => void;
  onImport: () => void;
}

export function WorkshopNavigation({ section, onNavigate, onManual, onPhoto, onBarcode, onImport }: WorkshopNavigationProps) {
  const drawer = useRef<HTMLDialogElement>(null);
  const intake = useRef<HTMLDetailsElement>(null);
  const links = (close?: () => void) => sections.map(({ id, label, icon: Icon }) => (
    <a key={id} href={routeHref(id)} aria-current={section === id ? 'page' : undefined}
      onClick={() => { close?.(); onNavigate(id); }}
      className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium ${section === id ? 'bg-accent-soft text-accent-strong' : 'text-zinc-700 hover:bg-zinc-100'}`}>
      <Icon size={18} aria-hidden="true" /> {label}
    </a>
  ));
  const brand = <div className="flex items-center gap-3 font-semibold text-zinc-950"><span className="grid size-9 place-items-center rounded-lg bg-zinc-900 text-orange-300"><Disc3 size={20} aria-hidden="true" /></span>3D Inventory</div>;
  const actions = [
    { label: 'Enter details manually', icon: Plus, run: onManual },
    { label: 'Take or upload a photo', icon: Camera, run: onPhoto },
    { label: 'Look up a barcode', icon: Barcode, run: onBarcode },
    { label: 'Import a list', icon: FileSpreadsheet, run: onImport },
  ];

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col gap-8 border-r border-zinc-200 bg-white p-5 lg:flex">
        {brand}
        <nav aria-label="Workshop" className="grid gap-1">{links()}</nav>
      </aside>
      <dialog ref={drawer} aria-label="Workshop navigation" className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-white p-5 backdrop:bg-zinc-950/45" onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX > bounds.right) drawer.current?.close();
      }}>
        <div className="mb-7 flex items-center justify-between gap-2">
          {brand}
          <button type="button" aria-label="Close navigation" className="grid size-11 place-items-center rounded-lg hover:bg-zinc-100" onClick={() => drawer.current?.close()}><X size={19} /></button>
        </div>
        <nav aria-label="Workshop" className="grid gap-1">{links(() => drawer.current?.close())}</nav>
      </dialog>
      <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 sm:px-6 lg:ml-60 lg:px-8">
        <div className="flex min-w-0 items-center gap-2 text-sm font-medium text-zinc-700">
          <button type="button" aria-label="Open navigation" aria-haspopup="dialog" className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-zinc-100 lg:hidden" onClick={() => drawer.current?.showModal()}><Menu size={21} /></button>
          <span className="truncate">{sections.find(({ id }) => id === section)?.label}</span>
        </div>
        <details ref={intake} className="relative shrink-0" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }} onKeyDown={(event) => {
          if (event.key === 'Escape' && event.currentTarget.open) {
            event.currentTarget.open = false;
            event.currentTarget.querySelector('summary')?.focus();
          }
        }}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg bg-accent px-3.5 text-sm font-semibold text-white hover:bg-accent-hover [&::-webkit-details-marker]:hidden"><Plus size={17} aria-hidden="true" /> Add spool</summary>
          <div className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg">
            {actions.map(({ label, icon: Icon, run }) => <button key={label} type="button" onClick={() => {
              intake.current?.querySelector('summary')?.focus();
              if (intake.current) intake.current.open = false;
              run();
            }} className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-zinc-800 hover:bg-zinc-100"><Icon size={17} aria-hidden="true" />{label}</button>)}
          </div>
        </details>
      </header>
    </>
  );
}
