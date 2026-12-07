import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  Plus,
  Printer as PrinterIcon,
  Trash2,
} from 'lucide-react';
import type { PrinterStatus, PrinterWithDetails } from '../../shared/types';
import { formatWeight } from '../lib/format';
import { MaintenancePanel } from './MaintenancePanel';
import { Tile } from './StockTiles';
import { routeHref } from '../lib/route';

const STATUS_BADGE: Record<PrinterStatus, { label: string; className: string }> = {
  active: { label: 'Active', className: 'bg-up-soft text-up before:bg-up' },
  idle: { label: 'Idle', className: 'bg-well text-muted-foreground before:bg-faint' },
  maintenance: { label: 'Maintenance', className: 'bg-warn-soft text-warn before:bg-warn' },
  offline: { label: 'Offline', className: 'bg-down-soft text-down before:bg-down' },
};

interface PrinterListProps {
  printers: PrinterWithDetails[];
  loading: boolean;
  onAddPrinter: () => void;
  onEditPrinter: (printer: PrinterWithDetails) => void;
  onDeletePrinter: (printer: PrinterWithDetails) => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
}

export function PrinterList({
  printers,
  loading,
  onAddPrinter,
  onEditPrinter,
  onDeletePrinter,
  onRefresh,
  onToast,
}: PrinterListProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (printers.length === 0) return;
    setExpandedIds((prev) => {
      let changed = false;
      const next = { ...prev };
      printers.forEach((printer, index) => {
        if (next[printer.id] === undefined) {
          next[printer.id] = index === 0 || printer.overdueCount > 0;
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [printers]);

  const summary = useMemo(() => {
    const overdue = printers.reduce((sum, p) => sum + p.overdueCount, 0);
    const dueSoon = printers.reduce((sum, p) => sum + p.dueSoonCount, 0);
    const active = printers.filter((p) => p.status === 'active').length;
    return { overdue, dueSoon, active };
  }, [printers]);

  const isExpanded = (printer: PrinterWithDetails): boolean => {
    return Boolean(expandedIds[printer.id]);
  };

  const toggleExpanded = (printer: PrinterWithDetails) => {
    setExpandedIds((prev) => ({ ...prev, [printer.id]: !prev[printer.id] }));
  };

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2].map((i) => (
          <div
            key={i}
            className="pane h-40 animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (printers.length === 0) {
    return (
      <div className="pane animate-land px-5 py-8 sm:px-8 sm:py-10">
        <div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-ink text-subtle">
          <PrinterIcon className="h-6 w-6" />
        </div>
        <h2 className="text-[22px] font-semibold tracking-tight text-ink">No 3D printers added yet</h2>
        <p className="mt-1.5 text-sm text-zinc-500">
          Snap a photo of your printers to track nozzle sizes, loaded filament spools, and
          recurring maintenance like nozzle changes, lubrication, and belt tension checks.
        </p>
        <button
          type="button"
          onClick={onAddPrinter}
          className="btn btn-ink mt-6"
        >
          <Plus className="h-4 w-4" />
          Add First Printer
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onAddPrinter}
          className="btn btn-ink"
        >
          <Plus className="h-4 w-4" />
          Add printer
        </button>
      </div>
      <section aria-label="Maintenance summary" className="grid grid-cols-1 gap-2.5 min-[520px]:grid-cols-3 sm:gap-3">
        <Tile variant="ink" delay={0} label="Printers" figure={String(printers.length)}
          pill={{ tone: 'up', text: `${printers.filter((printer) => printer.status === 'active').length} active` }} />
        <Tile variant="light" delay={70} label="Overdue tasks" figure={String(summary.overdue)}
          pill={summary.overdue ? { tone: 'down', text: 'Needs attention' } : { tone: 'up', text: 'All caught up' }} />
        <Tile variant="mid" delay={140} label="Due in 7 days" figure={String(summary.dueSoon)}
          pill={summary.dueSoon ? { tone: 'warn', text: 'Coming up' } : { tone: 'plain', text: 'Nothing soon' }} />
      </section>

      {/* Printer Cards */}
      <div className="space-y-3.5">
        {printers.map((printer) => {
          const expanded = isExpanded(printer);
          const badge = STATUS_BADGE[printer.status] ?? STATUS_BADGE.idle;

          return (
            <section
              key={printer.id}
              className="pane overflow-hidden animate-land [animation-delay:200ms]"
            >
              {/* Printer Header Row */}
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                <div className="flex items-start gap-3.5 flex-1 min-w-0">
                  <div className="size-20 shrink-0 overflow-hidden rounded-2xl bg-well">
                    {printer.photoUrl ? (
                      <img
                        src={printer.photoUrl}
                        alt={printer.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-zinc-400">
                        <PrinterIcon className="h-8 w-8" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-base font-semibold tracking-tight text-ink">
                        {printer.name}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-2xs font-semibold before:size-1.5 before:rounded-full ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="rounded-full bg-well px-2 py-0.5 font-mono text-2xs font-semibold text-muted-foreground">
                        {printer.nozzleSizeMm}mm nozzle
                      </span>
                    </div>

                    {(printer.brand || printer.model) && (
                      <p className="mt-0.5 text-xs font-medium text-zinc-500">
                        {[printer.brand, printer.model].filter(Boolean).join(' · ')}
                      </p>
                    )}

                    {printer.notes && (
                      <p className="mt-1 text-xs text-zinc-500">{printer.notes}</p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-zinc-700">Loaded:</span>
                      {printer.mountedFilaments.length === 0 && <span className="text-zinc-600">No filament</span>}
                      {printer.mountedFilaments.map((spool) => (
                        <a
                          key={spool.id}
                          href={routeHref('filaments', spool.id)}
                          className="glass inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 font-semibold text-ink hover:bg-white"
                        >
                          <span
                            className="size-3 rounded-full border border-black/15"
                            style={{ backgroundColor: spool.colorHex }}
                            aria-hidden="true"
                          />
                          {spool.brand} {spool.colorName} {spool.material} · {formatWeight(spool.remainingWeightG)}
                        </a>
                      ))}
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {printer.overdueCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-2xs font-semibold text-red-700">
                          <AlertCircle className="h-3 w-3" />
                          {printer.overdueCount} Overdue
                        </span>
                      )}
                      {printer.dueSoonCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-2xs font-semibold text-amber-800">
                          <Clock className="h-3 w-3" />
                          {printer.dueSoonCount} Due Soon
                        </span>
                      )}
                      {printer.overdueCount === 0 && printer.dueSoonCount === 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-2xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Maintenance Up to Date
                        </span>
                      )}

                    </div>
                  </div>
                </div>

                {/* Printer actions */}
                <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5 sm:border-t-0 sm:pt-0">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditPrinter(printer)}
                      className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-well hover:text-ink"
                      aria-label={`Edit ${printer.name}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePrinter(printer)}
                      className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-down-soft hover:text-down"
                      aria-label={`Delete ${printer.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleExpanded(printer)}
                    className="btn min-h-9 px-3.5 text-xs"
                  >
                    Maintenance ({printer.tasks.length})
                    {expanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {expanded && (
                <MaintenancePanel
                  printer={printer}
                  onRefresh={onRefresh}
                  onToast={onToast}
                />
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
