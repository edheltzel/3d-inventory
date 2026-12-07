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
import { routeHref } from '../lib/route';

const STATUS_BADGE: Record<PrinterStatus, { label: string; className: string }> = {
  active: { label: 'Active', className: 'bg-emerald-100 text-emerald-800' },
  idle: { label: 'Idle', className: 'bg-zinc-100 text-zinc-700' },
  maintenance: { label: 'Maintenance', className: 'bg-amber-100 text-amber-800' },
  offline: { label: 'Offline', className: 'bg-zinc-200 text-zinc-600' },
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
            className="h-40 animate-pulse rounded-2xl border border-zinc-200 bg-white"
          />
        ))}
      </div>
    );
  }

  if (printers.length === 0) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-zinc-200 bg-white p-7 text-center shadow-xs">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-700">
          <PrinterIcon className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-semibold text-zinc-900">No 3D printers added yet</h2>
        <p className="mt-1.5 text-sm text-zinc-500">
          Snap a photo of your printers to track nozzle sizes, loaded filament spools, and
          recurring maintenance like nozzle changes, lubrication, and belt tension checks.
        </p>
        <button
          type="button"
          onClick={onAddPrinter}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-accent-hover"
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
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover"
        >
          <Plus className="h-4 w-4" />
          Add printer
        </button>
      </div>
      {/* Maintenance Overview Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-zinc-200/90 bg-white px-4 py-3 shadow-2xs">
          <p className="text-2xs font-medium text-zinc-500">Printers</p>
          <p className="mt-0.5 text-xl font-bold text-zinc-900">{printers.length}</p>
        </div>
        <div
          className={`rounded-2xl border px-4 py-3 shadow-2xs ${
            summary.overdue > 0
              ? 'border-red-200 bg-red-50/70'
              : 'border-zinc-200/90 bg-white'
          }`}
        >
          <p className="text-2xs font-medium text-zinc-600">Overdue Tasks</p>
          <p
            className={`mt-0.5 text-xl font-bold ${
              summary.overdue > 0 ? 'text-red-600' : 'text-emerald-600'
            }`}
          >
            {summary.overdue}
          </p>
        </div>
        <div
          className={`rounded-2xl border px-4 py-3 shadow-2xs ${
            summary.dueSoon > 0
              ? 'border-amber-200 bg-amber-50/70'
              : 'border-zinc-200/90 bg-white'
          }`}
        >
          <p className="text-2xs font-medium text-zinc-600">Due Soon (7d)</p>
          <p
            className={`mt-0.5 text-xl font-bold ${
              summary.dueSoon > 0 ? 'text-amber-700' : 'text-zinc-900'
            }`}
          >
            {summary.dueSoon}
          </p>
        </div>
      </div>

      {/* Printer Cards */}
      <div className="space-y-3.5">
        {printers.map((printer) => {
          const expanded = isExpanded(printer);
          const badge = STATUS_BADGE[printer.status] ?? STATUS_BADGE.idle;

          return (
            <section
              key={printer.id}
              className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-2xs"
            >
              {/* Printer Header Row */}
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                <div className="flex items-start gap-3.5 flex-1 min-w-0">
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100">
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
                      <h3 className="truncate text-base font-bold text-zinc-900">
                        {printer.name}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-2xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-2xs font-semibold text-zinc-700">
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
                          className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 font-medium text-zinc-800 hover:bg-zinc-100"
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
                <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 sm:border-t-0 sm:pt-0">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditPrinter(printer)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                      aria-label={`Edit ${printer.name}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePrinter(printer)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Delete ${printer.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleExpanded(printer)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-100"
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
