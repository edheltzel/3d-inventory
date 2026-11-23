import { useEffect, useState } from 'react';
import { Camera, Check, Loader2, Printer as PrinterIcon, X } from 'lucide-react';
import {
  PRINTER_STATUSES,
  type PrinterInput,
  type PrinterStatus,
  type PrinterWithDetails,
} from '../../shared/types';
import { api } from '../lib/api';

const NOZZLE_PRESETS = [0.2, 0.4, 0.6, 0.8];

const STATUS_LABELS: Record<PrinterStatus, string> = {
  active: 'Active / Printing',
  idle: 'Idle / Ready',
  maintenance: 'In Maintenance',
  offline: 'Offline',
};

interface PrinterFormModalProps {
  open: boolean;
  editingPrinter: PrinterWithDetails | null;
  pendingPhotoDataUrl: string | null;
  onClose: () => void;
  onRequestPhotoCapture: () => void;
  onClearPendingPhoto: () => void;
  onSaved: (printer: PrinterWithDetails, isEdit: boolean) => void;
}

export function PrinterFormModal({
  open,
  editingPrinter,
  pendingPhotoDataUrl,
  onClose,
  onRequestPhotoCapture,
  onClearPendingPhoto,
  onSaved,
}: PrinterFormModalProps) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [nozzleSizeMm, setNozzleSizeMm] = useState(0.4);
  const [status, setStatus] = useState<PrinterStatus>('idle');
  const [notes, setNotes] = useState('');
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingPrinter) {
      setName(editingPrinter.name);
      setBrand(editingPrinter.brand);
      setModel(editingPrinter.model);
      setNozzleSizeMm(editingPrinter.nozzleSizeMm);
      setStatus(editingPrinter.status);
      setNotes(editingPrinter.notes);
      setExistingPhotoUrl(editingPrinter.photoUrl);
    } else {
      setName('');
      setBrand('');
      setModel('');
      setNozzleSizeMm(0.4);
      setStatus('idle');
      setNotes('');
      setExistingPhotoUrl(null);
    }
  }, [open, editingPrinter]);

  if (!open) return null;

  const previewSrc = pendingPhotoDataUrl || existingPhotoUrl;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Please enter a printer name.');
      return;
    }

    setSaving(true);
    try {
      let finalPhotoUrl = existingPhotoUrl;
      if (pendingPhotoDataUrl) {
        const uploaded = await api.uploadPhotoDataUrl(pendingPhotoDataUrl);
        finalPhotoUrl = uploaded.photoUrl;
      }

      const payload: PrinterInput = {
        name: name.trim(),
        brand: brand.trim(),
        model: model.trim(),
        nozzleSizeMm,
        status,
        photoUrl: finalPhotoUrl,
        notes: notes.trim(),
      };

      const saved = editingPrinter
        ? await api.updatePrinter(editingPrinter.id, payload)
        : await api.createPrinter(payload);

      onSaved(saved, Boolean(editingPrinter));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save printer');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingPrinter ? 'Edit 3D printer' : 'Add 3D printer'}
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              {editingPrinter ? 'Edit 3D Printer' : 'Add 3D Printer'}
            </h2>
            <p className="text-xs text-zinc-500">
              Track hardware specs, loaded spools, and maintenance schedules
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100"
            aria-label="Close printer form"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4">
          <div className="space-y-4">
            {/* Photo */}
            <div className="flex items-center gap-3.5 rounded-2xl border border-zinc-200 bg-zinc-50 p-3">
              {previewSrc ? (
                <img
                  src={previewSrc}
                  alt="3D printer preview"
                  className="h-20 w-20 shrink-0 rounded-xl border border-zinc-200 object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100 text-zinc-400">
                  <PrinterIcon className="h-8 w-8" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-zinc-900">
                  {previewSrc ? 'Printer photo attached' : 'Add a printer photo'}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  Snap with your phone camera or upload from gallery.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onRequestPhotoCapture}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {previewSrc ? 'Replace Photo' : 'Take / Upload Photo'}
                  </button>
                  {previewSrc && (
                    <button
                      type="button"
                      onClick={() => {
                        setExistingPhotoUrl(null);
                        onClearPendingPhoto();
                      }}
                      className="rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-200/70"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="printer-name"
                className="mb-1.5 block text-xs font-semibold text-zinc-700"
              >
                Printer Name *
              </label>
              <input
                id="printer-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Bambu X1C — Workbench"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="printer-brand"
                  className="mb-1.5 block text-xs font-semibold text-zinc-700"
                >
                  Brand
                </label>
                <input
                  id="printer-brand"
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. Bambu Lab, Prusa"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label
                  htmlFor="printer-model"
                  className="mb-1.5 block text-xs font-semibold text-zinc-700"
                >
                  Model
                </label>
                <input
                  id="printer-model"
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="e.g. X1-Carbon, MK4S"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-orange-500"
                />
              </div>
            </div>

            {/* Nozzle size */}
            <div>
              <label
                htmlFor="printer-nozzle"
                className="mb-1.5 block text-xs font-semibold text-zinc-700"
              >
                Nozzle Size (mm)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {NOZZLE_PRESETS.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setNozzleSizeMm(size)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                      nozzleSizeMm === size
                        ? 'bg-zinc-900 text-white'
                        : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    {size} mm
                  </button>
                ))}
                <input
                  id="printer-nozzle"
                  type="number"
                  step="0.05"
                  min={0.1}
                  max={2.0}
                  value={nozzleSizeMm}
                  onChange={(e) => setNozzleSizeMm(Number(e.target.value))}
                  className="w-24 rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-orange-500"
                />
              </div>
            </div>

            {/* Status */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-zinc-700">Status</span>
              <div className="grid grid-cols-2 gap-2">
                {PRINTER_STATUSES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatus(st)}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      status === st
                        ? 'border-orange-500 bg-orange-50 text-orange-900'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    {STATUS_LABELS[st]}
                  </button>
                ))}
              </div>
            </div>

            {/* Notes */}
            <div>
              <label
                htmlFor="printer-notes"
                className="mb-1.5 block text-xs font-semibold text-zinc-700"
              >
                Notes
              </label>
              <textarea
                id="printer-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Nozzle material, build plate, mods, enclosure..."
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-orange-500"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-zinc-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-700 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              {editingPrinter ? 'Save Changes' : 'Add Printer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
