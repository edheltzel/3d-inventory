import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Loader2,
  RefreshCw,
  Sparkles,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type { ConfigStatus, VisionAnalysisResult } from '../../shared/types';
import { api } from '../lib/api';
import {
  processPhotoFile,
  processPhotoFromCanvas,
  type ProcessedPhoto,
} from '../lib/colorExtractor';

export interface CapturedFilamentPayload {
  photo: ProcessedPhoto;
  analysis: VisionAnalysisResult;
}

interface CameraCaptureModalProps {
  open: boolean;
  mode: 'filament' | 'printer';
  configStatus: ConfigStatus;
  onClose: () => void;
  onFilamentCaptured?: (payload: CapturedFilamentPayload) => void;
  onPrinterPhotoCaptured?: (photo: ProcessedPhoto) => void;
  onManualFallback?: () => void;
}

export function CameraCaptureModal({
  open,
  mode,
  configStatus,
  onClose,
  onFilamentCaptured,
  onPrinterPhotoCaptured,
  onManualFallback,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rearCameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const [liveCameraActive, setLiveCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [processing, setProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const stopCameraStream = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setLiveCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCameraStream();
      setCameraError(null);
      setProcessing(false);
      setProcessingStep('');
    }
    return () => {
      stopCameraStream();
    };
  }, [open]);

  if (!open) return null;

  const startLiveCamera = async (desiredFacing: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    stopCameraStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Live browser camera is unavailable here. Use "Phone Camera" or "Upload Photo" below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: desiredFacing },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setLiveCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(
        'Camera permission denied or no camera detected. You can still snap via Phone Camera or upload a photo.'
      );
    }
  };

  const handleFlipCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (liveCameraActive) {
      void startLiveCamera(next);
    }
  };

  const finalizeProcessedPhoto = async (photo: ProcessedPhoto) => {
    if (mode === 'printer') {
      stopCameraStream();
      onPrinterPhotoCaptured?.(photo);
      return;
    }

    setProcessing(true);
    setProcessingStep(
      configStatus.visionConfigured
        ? 'Detecting brand, color & material with AI vision...'
        : 'Extracting dominant spool color locally...'
    );

    try {
      const analysis = await api.analyzeFilamentPhoto({
        imageDataUrl: photo.dataUrl,
        fallbackColorHex: photo.dominantHex,
        fallbackColorName: photo.dominantColorName,
      });
      stopCameraStream();
      onFilamentCaptured?.({ photo, analysis });
    } catch {
      stopCameraStream();
      onFilamentCaptured?.({
        photo,
        analysis: {
          mode: 'fallback',
          provider: 'local_color',
          notice:
            'Could not reach vision endpoint — extracted dominant color locally. Review details below.',
          confidence: 'low',
          detected: {
            brand: '',
            colorName: photo.dominantColorName,
            colorHex: photo.dominantHex,
            material: 'PLA',
            weightGrams: 1000,
            diameterMm: 1.75,
            notes: '',
          },
        },
      });
    } finally {
      setProcessing(false);
      setProcessingStep('');
    }
  };

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    setProcessing(true);
    setProcessingStep('Capturing photo...');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const photo = await processPhotoFromCanvas(canvas);
      await finalizeProcessedPhoto(photo);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Failed to capture frame');
      setProcessing(false);
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setCameraError(null);
    setProcessing(true);
    setProcessingStep('Preparing photo...');
    try {
      const photo = await processPhotoFile(file);
      await finalizeProcessedPhoto(photo);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Could not process selected image');
      setProcessing(false);
      setProcessingStep('');
    }
  };

  const isFilament = mode === 'filament';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-zinc-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isFilament ? 'Scan or capture filament spool' : 'Capture printer photo'}
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              {isFilament ? 'Scan Filament Spool' : 'Add Printer Photo'}
            </h2>
            <p className="text-xs text-zinc-500">
              {isFilament
                ? configStatus.visionConfigured
                  ? `AI vision active (${configStatus.visionProvider}) — auto-fills brand, color & material`
                  : 'Local color extraction active — auto-fills swatch color for fast entry'
                : 'Snap your 3D printer or upload a photo from your device'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="Close camera modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5">
          {processing ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 px-6 py-14 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-orange-100 text-orange-600">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
              <p className="text-sm font-semibold text-zinc-900">{processingStep}</p>
              <p className="mt-1 text-xs text-zinc-500">
                You will be able to review and edit every field before saving.
              </p>
            </div>
          ) : liveCameraActive ? (
            <div className="space-y-3">
              <div className="relative overflow-hidden rounded-2xl bg-zinc-950 aspect-[4/3]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="h-full w-full object-cover"
                />
                {/* Spool framing reticle */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-44 w-44 rounded-full border-2 border-dashed border-white/75 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]" />
                </div>
                <div className="absolute top-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white">
                  {isFilament ? 'Center spool & label in ring' : 'Frame your 3D printer'}
                </div>
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                  aria-label="Switch camera"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={stopCameraStream}
                  className="rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancel Live View
                </button>
                <button
                  type="button"
                  onClick={handleCaptureFrame}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-orange-700 active:scale-[0.99]"
                >
                  <Camera className="h-4 w-4" />
                  Capture Photo
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Hidden native file inputs */}
              <input
                ref={rearCameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                data-testid="rear-camera-input"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  void handleFileSelected(file);
                }}
              />
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                data-testid="upload-photo-input"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  void handleFileSelected(file);
                }}
              />

              {/* Dropzone / primary capture card */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  void handleFileSelected(file);
                }}
                className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
                  isDragging
                    ? 'border-orange-500 bg-orange-50'
                    : 'border-zinc-300 bg-zinc-50/80'
                }`}
              >
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
                  <Camera className="h-6 w-6" />
                </div>
                <p className="text-sm font-semibold text-zinc-900">
                  {isFilament
                    ? 'Snap your filament spool label & color'
                    : 'Snap or upload a photo of your 3D printer'}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {isFilament
                    ? 'Works with your phone rear camera, live viewfinder, or desktop photo upload.'
                    : 'Drag and drop an image here, or choose a capture method below.'}
                </p>

                <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => rearCameraInputRef.current?.click()}
                    className="flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-orange-700 active:scale-[0.99]"
                  >
                    <Camera className="h-4 w-4" />
                    Phone Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => uploadInputRef.current?.click()}
                    className="flex items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 active:scale-[0.99]"
                  >
                    <Upload className="h-4 w-4" />
                    Upload Photo
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void startLiveCamera('environment')}
                  className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                >
                  <Video className="h-3.5 w-3.5 text-zinc-500" />
                  Open Live Camera Viewfinder
                </button>
              </div>

              {cameraError && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  {cameraError}
                </div>
              )}

              {isFilament && (
                <div className="flex items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-xs text-zinc-600">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                  <div>
                    {configStatus.visionConfigured ? (
                      <span>
                        <strong>AI Vision Ready:</strong> Brand, color swatch, material, and
                        label weight will be pre-filled automatically.
                      </span>
                    ) : (
                      <span>
                        <strong>No Vision API Key Configured:</strong> Dominant swatch color is
                        extracted locally in your browser so you can finish entry in seconds.
                        Set <code className="rounded bg-zinc-200/80 px-1 py-0.5">OPENAI_API_KEY</code>{' '}
                        or <code className="rounded bg-zinc-200/80 px-1 py-0.5">ANTHROPIC_API_KEY</code>{' '}
                        on the server to enable AI label reading.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {isFilament && onManualFallback && (
                <button
                  type="button"
                  onClick={onManualFallback}
                  className="w-full py-2 text-center text-xs font-medium text-zinc-500 underline-offset-2 hover:text-zinc-900 hover:underline"
                >
                  Skip photo and enter filament details manually
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
