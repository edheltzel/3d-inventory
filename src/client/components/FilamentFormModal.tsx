import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Info,
  Loader2,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import {
  FILAMENT_MATERIALS,
  type Filament,
  type FilamentInput,
  type FilamentMaterial,
  type FilamentSource,
  type FilamentSourcedData,
  type PrinterWithDetails,
  type VisionAnalysisResult,
} from '../../shared/types';
import { findNearestFilamentColor, normalizeHexColor } from '../../shared/colors';
import {
  buildLocationTree,
  flattenLocationTree,
  MIN_LOCATION_LEVELS,
  type StorageLocation,
} from '../../shared/locations';
import type { BarcodeMatch } from '../../shared/barcode';
import { api } from '../lib/api';

const POPULAR_BRANDS = [
  'Bambu Lab',
  'Polymaker',
  'Prusament',
  'eSUN',
  'Overture',
  'Hatchbox',
  'Elegoo',
  'Sunlu',
];

const WEIGHT_PRESETS = [250, 500, 750, 1000, 2000];

export interface FilamentDraftFromCapture {
  photoDataUrl: string;
  analysis: VisionAnalysisResult;
}

interface FilamentFormModalProps {
  open: boolean;
  editingFilament: Filament | null;
  captureDraft: FilamentDraftFromCapture | null;
  barcodeMatch: BarcodeMatch | null;
  printers: PrinterWithDetails[];
  locations: StorageLocation[];
  onClose: () => void;
  onRetakePhoto: () => void;
  onSaved: (filament: Filament, isEdit: boolean) => void;
}

export function FilamentFormModal({
  open,
  editingFilament,
  captureDraft,
  barcodeMatch,
  printers,
  locations,
  onClose,
  onRetakePhoto,
  onSaved,
}: FilamentFormModalProps) {
  const [brand, setBrand] = useState('');
  const [colorName, setColorName] = useState('');
  const [colorHex, setColorHex] = useState('#EA580C');
  const [material, setMaterial] = useState<FilamentMaterial>('PLA');
  const [freshWeightG, setFreshWeightG] = useState(1000);
  const [remainingWeightG, setRemainingWeightG] = useState(1000);
  const [quantity, setQuantity] = useState(1);
  const [diameterMm, setDiameterMm] = useState(1.75);
  const [locationMode, setLocationMode] = useState<'storage' | 'printer'>('storage');
  const [location, setLocation] = useState('');
  const [locationId, setLocationId] = useState<string>('');
  const [printerId, setPrinterId] = useState<string>('');
  const [confirmOccupiedPrinter, setConfirmOccupiedPrinter] = useState(false);
  const [notes, setNotes] = useState('');
  const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(null);
  const [pendingPhotoDataUrl, setPendingPhotoDataUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [detectionBanner, setDetectionBanner] = useState<{
    kind: 'ai' | 'fallback';
    text: string;
  } | null>(null);
  const [source, setSource] = useState<FilamentSource>('manual');
  const [sourced, setSourced] = useState<FilamentSourcedData | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmOccupiedPrinter(false);

    if (editingFilament) {
      setBrand(editingFilament.brand);
      setColorName(editingFilament.colorName);
      setColorHex(editingFilament.colorHex);
      setMaterial(editingFilament.material);
      setFreshWeightG(editingFilament.freshWeightG);
      setRemainingWeightG(editingFilament.remainingWeightG);
      setQuantity(editingFilament.quantity);
      setDiameterMm(editingFilament.diameterMm);
      setLocationMode(editingFilament.printerId ? 'printer' : 'storage');
      setLocation(editingFilament.location);
      setLocationId(editingFilament.locationId || '');
      setPrinterId(editingFilament.printerId || '');
      setNotes(editingFilament.notes);
      setExistingPhotoUrl(editingFilament.photoUrl);
      setPendingPhotoDataUrl(null);
      setSource(editingFilament.source);
      setSourced(editingFilament.sourced);
      setNotice(null);
      setDetectionBanner(null);
    } else if (captureDraft) {
      const { analysis, photoDataUrl } = captureDraft;
      const d = analysis.detected;
      setBrand(d.brand || '');
      setColorName(d.colorName || findNearestFilamentColor(d.colorHex).name);
      setColorHex(normalizeHexColor(d.colorHex, '#EA580C'));
      setMaterial(d.material || 'PLA');
      const weight = d.weightGrams ?? 1000;
      setFreshWeightG(weight);
      setRemainingWeightG(weight);
      setQuantity(1);
      setDiameterMm(d.diameterMm ?? 1.75);
      setLocationMode('storage');
      setLocation('');
      setLocationId('');
      setPrinterId('');
      setNotes(d.notes || '');
      setExistingPhotoUrl(null);
      setPendingPhotoDataUrl(photoDataUrl);
      setSource(analysis.mode === 'ai' ? 'ai_vision' : 'color_fallback');
      setSourced({
        provider: analysis.provider,
        detectedAt: new Date().toISOString(),
        confidence: analysis.confidence,
        brand: d.brand || null,
        colorName: d.colorName,
        colorHex: d.colorHex,
        material: d.material,
        weightGrams: d.weightGrams,
        diameterMm: d.diameterMm,
        notes: d.notes || null,
      });
      setNotice(analysis.notice);
      setDetectionBanner(
        analysis.mode === 'ai'
          ? {
              kind: 'ai',
              text: `Auto-filled via ${analysis.provider} vision (${analysis.confidence} confidence). Review and adjust anything below.`,
            }
          : {
              kind: 'fallback',
              text:
                analysis.notice ||
                'Dominant color extracted locally. Enter brand and confirm details below.',
            }
      );
    } else if (barcodeMatch) {
      const weight = barcodeMatch.weightGrams ?? 1000;
      setBrand(barcodeMatch.brand);
      setColorName(barcodeMatch.colorName);
      setColorHex('#6B7280');
      setMaterial(
        FILAMENT_MATERIALS.includes(barcodeMatch.material as FilamentMaterial)
          ? (barcodeMatch.material as FilamentMaterial)
          : 'PLA'
      );
      setFreshWeightG(weight);
      setRemainingWeightG(weight);
      setQuantity(1);
      setDiameterMm(barcodeMatch.diameterMm ?? 1.75);
      setLocationMode('storage');
      setLocation('');
      setLocationId('');
      setPrinterId('');
      setNotes('');
      setExistingPhotoUrl(null);
      setPendingPhotoDataUrl(null);
      setSource('manual');
      setSourced({
        provider: 'manual',
        detectedAt: new Date().toISOString(),
        brand: barcodeMatch.brand,
        colorName: barcodeMatch.colorName,
        material: FILAMENT_MATERIALS.includes(barcodeMatch.material as FilamentMaterial)
          ? (barcodeMatch.material as FilamentMaterial)
          : null,
        weightGrams: barcodeMatch.weightGrams,
        diameterMm: barcodeMatch.diameterMm,
        notes: `Open Filament Database GTIN ${barcodeMatch.gtin}`,
      });
      setNotice(null);
      setDetectionBanner({
        kind: 'ai',
        text: `Filled from the Open Filament Database (GTIN ${barcodeMatch.gtin}). Confirm the color and location.`,
      });
      } else {
      setBrand('');
      setColorName('Signal Orange');
      setColorHex('#EA580C');
      setMaterial('PLA');
      setFreshWeightG(1000);
      setRemainingWeightG(1000);
      setQuantity(1);
      setDiameterMm(1.75);
      setLocationMode('storage');
      setLocation('');
      setLocationId('');
      setPrinterId('');
      setNotes('');
      setExistingPhotoUrl(null);
      setPendingPhotoDataUrl(null);
      setSource('manual');
      setSourced(null);
      setNotice(null);
      setDetectionBanner(null);
    }
  }, [open, editingFilament, captureDraft, barcodeMatch]);

  if (!open) return null;

  const selectedPrinter =
    locationMode === 'printer' && printerId
      ? printers.find((p) => p.id === printerId) ?? null
      : null;

  const otherMountedOnPrinter = selectedPrinter
    ? selectedPrinter.mountedFilaments.filter((f) => f.id !== editingFilament?.id)
    : [];

  const needsOccupancyConfirm =
    otherMountedOnPrinter.length > 0 && !confirmOccupiedPrinter;

  const previewImageSrc = pendingPhotoDataUrl || existingPhotoUrl;

  const handleColorPickerChange = (nextHex: string) => {
    const normalized = normalizeHexColor(nextHex, colorHex);
    setColorHex(normalized);
    if (!colorName.trim() || colorName === findNearestFilamentColor(colorHex).name) {
      setColorName(findNearestFilamentColor(normalized).name);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!brand.trim()) {
      setError('Please enter or select a filament brand.');
      return;
    }
    if (!colorName.trim()) {
      setError('Please enter a color name.');
      return;
    }
    if (needsOccupancyConfirm) {
      setError('Confirm adding a second spool to the occupied printer below.');
      return;
    }

    setSaving(true);
    try {
      let finalPhotoUrl = existingPhotoUrl;
      if (pendingPhotoDataUrl) {
        const uploaded = await api.uploadPhotoDataUrl(pendingPhotoDataUrl);
        finalPhotoUrl = uploaded.photoUrl;
      }

      const storageLocations = flattenLocationTree(buildLocationTree(locations));
        const chosen = storageLocations.find((node) => node.id === locationId) ?? null;
        if (locationMode === 'storage' && chosen && chosen.depth < MIN_LOCATION_LEVELS) {
          setError('Pick a location at least two levels deep, like a shelf inside a room.');
          return;
        }
      const resolvedLocation =
        locationMode === 'printer' && selectedPrinter
          ? selectedPrinter.name
          : chosen?.path || (!editingFilament?.locationId && !editingFilament?.printerId ? location.trim() : '') || undefined;

      const payload: FilamentInput = {
        brand: brand.trim(),
        colorName: colorName.trim(),
        colorHex: normalizeHexColor(colorHex, '#6B7280'),
        material,
        diameterMm,
        freshWeightG,
        remainingWeightG,
        quantity,
        location: resolvedLocation,
        locationId: locationMode === 'storage' && chosen ? chosen.id : null,
        printerId: locationMode === 'printer' && selectedPrinter ? selectedPrinter.id : null,
        photoUrl: finalPhotoUrl,
        notes: notes.trim(),
        source,
        sourced,
      };

      const saved = editingFilament
        ? await api.updateFilament(editingFilament.id, payload)
        : await api.createFilament(payload);

      onSaved(saved, Boolean(editingFilament));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save filament');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingFilament ? 'Edit filament spool' : 'Review and save filament'}
    >
      <div className="flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              {editingFilament
                ? 'Edit Filament Spool'
                : captureDraft
                  ? 'Review Detected Spool'
                  : 'Add Filament Spool'}
            </h2>
            <p className="text-xs text-zinc-500">
              Fast workshop entry — tweak any field before saving
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="Close form"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4">
          <div className="space-y-4">
            {/* AI / Fallback Notice */}
            {detectionBanner && (
              <div
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                  detectionBanner.kind === 'ai'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {detectionBanner.kind === 'ai' ? (
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                )}
                <span>{detectionBanner.text}</span>
              </div>
            )}

            {/* Photo preview + retake */}
            <div className="flex items-center gap-3.5 rounded-2xl border border-zinc-200 bg-zinc-50 p-3">
              {previewImageSrc ? (
                <img
                  src={previewImageSrc}
                  alt="Captured filament spool"
                  className="h-20 w-20 shrink-0 rounded-xl border border-zinc-200 object-cover"
                />
              ) : (
                <div
                  className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-zinc-200"
                  style={{ backgroundColor: colorHex }}
                >
                  <div className="h-7 w-7 rounded-full border-4 border-white/80 bg-zinc-900/30" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-zinc-900">
                  {previewImageSrc ? 'Spool photo attached' : 'No spool photo yet'}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  {notice
                    ? 'Swatch extracted from photo center.'
                    : 'Attach or retake a photo to auto-fill color & label.'}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onRetakePhoto}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {previewImageSrc ? 'Retake Photo' : 'Take / Upload Photo'}
                  </button>
                  {previewImageSrc && (
                    <button
                      type="button"
                      onClick={() => {
                        setExistingPhotoUrl(null);
                        setPendingPhotoDataUrl(null);
                      }}
                      className="rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Brand */}
            <div>
              <label
                htmlFor="filament-brand"
                className="mb-1.5 block text-xs font-semibold text-zinc-700"
              >
                Brand / Manufacturer *
              </label>
              <input
                id="filament-brand"
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Bambu Lab, Polymaker, Prusament..."
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {POPULAR_BRANDS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBrand(b)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      brand.toLowerCase() === b.toLowerCase()
                        ? 'bg-zinc-900 text-white'
                        : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>

            {/* Color Name + Swatch Picker */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="filament-color-name"
                  className="mb-1.5 block text-xs font-semibold text-zinc-700"
                >
                  Color Name *
                </label>
                <input
                  id="filament-color-name"
                  type="text"
                  required
                  value={colorName}
                  onChange={(e) => setColorName(e.target.value)}
                  placeholder="e.g. Matte Terracotta"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                />
              </div>
              <div>
                <label
                  htmlFor="filament-color-hex"
                  className="mb-1.5 block text-xs font-semibold text-zinc-700"
                >
                  Color Swatch & Hex
                </label>
                <div className="flex items-center gap-2">
                  <label className="relative flex h-[42px] w-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-zinc-300 shadow-xs">
                    <span
                      className="h-full w-full"
                      style={{ backgroundColor: normalizeHexColor(colorHex) }}
                    />
                    <input
                      type="color"
                      value={normalizeHexColor(colorHex)}
                      onChange={(e) => handleColorPickerChange(e.target.value)}
                      className="sr-only"
                      aria-label="Pick filament color"
                    />
                  </label>
                  <input
                    id="filament-color-hex"
                    type="text"
                    value={colorHex}
                    onChange={(e) => setColorHex(e.target.value)}
                    onBlur={() => setColorHex(normalizeHexColor(colorHex, '#6B7280'))}
                    placeholder="#EA580C"
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 font-mono text-sm text-zinc-900 uppercase outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                  />
                </div>
              </div>
            </div>

            {/* Material Pills */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-zinc-700">
                Material Type *
              </span>
              <div className="flex flex-wrap gap-1.5">
                {FILAMENT_MATERIALS.map((mat) => (
                  <button
                    key={mat}
                    type="button"
                    onClick={() => setMaterial(mat)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      material === mat
                        ? 'bg-orange-600 text-white shadow-xs'
                        : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    {mat}
                  </button>
                ))}
              </div>
            </div>

            {/* Weight & Quantity */}
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50/80 p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-700">
                  Spool Weight & Remaining Estimate
                </span>
                <div className="flex gap-1">
                  {WEIGHT_PRESETS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        setFreshWeightG(w);
                        if (!editingFilament || remainingWeightG > w) {
                          setRemainingWeightG(w);
                        }
                      }}
                      className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                        freshWeightG === w
                          ? 'bg-zinc-900 text-white'
                          : 'bg-white text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-100'
                      }`}
                    >
                      {w >= 1000 ? `${w / 1000}kg` : `${w}g`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="filament-remaining"
                    className="mb-1 block text-[11px] font-medium text-zinc-600"
                  >
                    Remaining (g)
                  </label>
                  <input
                    id="filament-remaining"
                    type="number"
                    min={0}
                    max={50000}
                    value={remainingWeightG}
                    onChange={(e) => setRemainingWeightG(Math.max(0, Number(e.target.value)))}
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="filament-fresh"
                    className="mb-1 block text-[11px] font-medium text-zinc-600"
                  >
                    Fresh Weight (g)
                  </label>
                  <input
                    id="filament-fresh"
                    type="number"
                    min={50}
                    max={50000}
                    value={freshWeightG}
                    onChange={(e) => setFreshWeightG(Math.max(0, Number(e.target.value)))}
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="filament-qty"
                    className="mb-1 block text-[11px] font-medium text-zinc-600"
                  >
                    Quantity
                  </label>
                  <input
                    id="filament-qty"
                    type="number"
                    min={1}
                    max={999}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div className="mt-2.5 flex items-center gap-2">
                <span className="text-[11px] font-medium text-zinc-600">Diameter:</span>
                {[1.75, 2.85].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDiameterMm(d)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      diameterMm === d
                        ? 'bg-zinc-900 text-white'
                        : 'bg-white text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-100'
                    }`}
                  >
                    {d} mm
                  </button>
                ))}
              </div>
            </div>

            {/* Storage Location or Mounted Printer */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-700">Where does it live?</span>
                {printers.length > 0 && (
                  <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 text-[11px] font-medium">
                    <button
                      type="button"
                      onClick={() => {
                        setLocationMode('storage');
                        setPrinterId('');
                      }}
                      className={`rounded-md px-2.5 py-1 ${
                        locationMode === 'storage'
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-600'
                      }`}
                    >
                      Storage Bin
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLocationMode('printer');
                        if (!printerId && printers[0]) {
                          setPrinterId(printers[0].id);
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${
                        locationMode === 'printer'
                          ? 'bg-white text-zinc-900 shadow-xs'
                          : 'text-zinc-600'
                      }`}
                    >
                      <Printer className="h-3 w-3" />
                      On Printer
                    </button>
                  </div>
                )}
              </div>

              {locationMode === 'storage' ? (
                <LocationPicker locations={locations} locationId={locationId} onChange={setLocationId} />
              ) : (
                <div className="space-y-2">
                  <select
                    value={printerId}
                    onChange={(e) => {
                      setPrinterId(e.target.value);
                      setConfirmOccupiedPrinter(false);
                    }}
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-orange-500"
                  >
                    <option value="">Select a printer...</option>
                    {printers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.mountedFilaments.length} loaded)
                      </option>
                    ))}
                  </select>
                  {otherMountedOnPrinter.length > 0 && (
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                      <input
                        type="checkbox"
                        checked={confirmOccupiedPrinter}
                        onChange={(e) => setConfirmOccupiedPrinter(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-amber-400 text-orange-600 focus:ring-orange-500"
                      />
                      <span>
                        <AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-amber-600" />
                        <strong>{selectedPrinter?.name}</strong> already holds{' '}
                        {otherMountedOnPrinter.map((f) => `${f.brand} ${f.colorName}`).join(', ')}.
                        Moving to a printer does not decrement stock — confirm loading an additional
                        spool (e.g., AMS/MMU).
                      </span>
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* Notes */}
            <div>
              <label
                htmlFor="filament-notes"
                className="mb-1.5 block text-xs font-semibold text-zinc-700"
              >
                Notes (print temps, drying, finish)
              </label>
              <textarea
                id="filament-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Matte finish, dry 4h at 50°C, 210°C nozzle..."
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}
          </div>

          {/* Sticky Footer Actions */}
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
              {editingFilament ? 'Save Changes' : 'Save Spool'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function LocationPicker({
  locations,
  locationId,
  onChange,
}: {
  locations: StorageLocation[];
  locationId: string;
  onChange: (id: string) => void;
}) {
  const options = flattenLocationTree(buildLocationTree(locations)).filter(
    (node) => node.depth >= MIN_LOCATION_LEVELS
  );
  if (options.length === 0) {
    return (
      <p className="rounded-xl bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-500">
        New spools use Workshop / Shelf 1 / Bin 1. Add alternatives under Locations.
      </p>
    );
  }
  return (
    <select
      value={locationId}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-orange-500"
    >
      <option value="">Use default location</option>
      {options.map((node) => (
        <option key={node.id} value={node.id}>
          {node.path}
        </option>
      ))}
    </select>
  );
}
