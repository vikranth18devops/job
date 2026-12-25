import React, { useEffect, useRef, useState } from 'react';
import { Check, Minus, Move, Plus, RotateCcw, RotateCw, X } from 'lucide-react';
import { Button } from '@hiresphere/shared-ui';

const VIEW_SIZE = 260;
const OUTPUT_SIZE = 512;

export const ProfilePhotoCropModal: React.FC<{
  file: File | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
}> = ({ file, busy = false, onCancel, onConfirm }) => {
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0); // 0 | 90 | 180 | 270
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false, startX: 0, startY: 0, origX: 0, origY: 0,
  });

  useEffect(() => {
    if (!file) {
      setImgUrl(null);
      setImgEl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setImgUrl(url);
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });

    const img = new Image();
    img.onload = () => setImgEl(img);
    img.src = url;

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  if (!file || !imgUrl) return null;

  const isSwapped = rotation % 180 !== 0;
  const natW = imgEl ? (isSwapped ? imgEl.naturalHeight : imgEl.naturalWidth) : 1;
  const natH = imgEl ? (isSwapped ? imgEl.naturalWidth : imgEl.naturalHeight) : 1;

  // Base scale covers the circular viewport completely at zoom = 1
  const baseScale = imgEl ? Math.max(VIEW_SIZE / natW, VIEW_SIZE / natH) : 1;
  const effectiveScale = baseScale * zoom;
  const drawW = (imgEl ? imgEl.naturalWidth : VIEW_SIZE) * effectiveScale;
  const drawH = (imgEl ? imgEl.naturalHeight : VIEW_SIZE) * effectiveScale;
  const dispW = natW * effectiveScale;
  const dispH = natH * effectiveScale;

  const clampOffset = (nx: number, ny: number, z = zoom, rot = rotation) => {
    if (!imgEl) return { x: 0, y: 0 };
    const sw = rot % 180 !== 0;
    const nw = sw ? imgEl.naturalHeight : imgEl.naturalWidth;
    const nh = sw ? imgEl.naturalWidth : imgEl.naturalHeight;
    const bs = Math.max(VIEW_SIZE / nw, VIEW_SIZE / nh);
    const maxX = Math.max(0, (nw * bs * z - VIEW_SIZE) / 2);
    const maxY = Math.max(0, (nh * bs * z - VIEW_SIZE) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, nx)),
      y: Math.min(maxY, Math.max(-maxY, ny)),
    };
  };

  const applyZoom = (nextZoom: number) => {
    const z = Math.min(3.5, Math.max(1, Number(nextZoom.toFixed(2))));
    setZoom(z);
    setOffset((prev) => clampOffset(prev.x, prev.y, z, rotation));
  };

  const rotate90 = () => {
    const nextRot = (rotation + 90) % 360;
    setRotation(nextRot);
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom, nextRot));
  };

  const reset = () => {
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.origX + dx, dragRef.current.origY + dy));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current.active = false;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    applyZoom(zoom + (e.deltaY < 0 ? 0.12 : -0.12));
  };

  const handleSave = () => {
    if (!imgEl) return;
    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ratio = OUTPUT_SIZE / VIEW_SIZE;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

    ctx.save();
    ctx.translate(OUTPUT_SIZE / 2 + offset.x * ratio, OUTPUT_SIZE / 2 + offset.y * ratio);
    ctx.rotate((rotation * Math.PI) / 180);
    const outW = drawW * ratio;
    const outH = drawH * ratio;
    ctx.drawImage(imgEl, -outW / 2, -outH / 2, outW, outH);
    ctx.restore();

    canvas.toBlob((blob) => {
      if (!blob) return;
      const baseName = (file.name || 'avatar').replace(/\.[^.]+$/, '');
      onConfirm(new File([blob], `${baseName}-cropped.png`, { type: 'image/png' }));
    }, 'image/png', 0.94);
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--hs-border)' }}>
          <div>
            <h3 className="font-extrabold text-base">Crop &amp; Adjust Profile Photo</h3>
            <p className="text-[11px]" style={{ color: 'var(--hs-muted)' }}>
              Drag to reposition · Scroll or use slider to zoom
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg border hover:opacity-80"
            style={{ borderColor: 'var(--hs-border)' }}
            title="Cancel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Interactive Circular Crop Viewport */}
          <div className="flex flex-col items-center gap-2.5">
            <div
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onWheel={onWheel}
              className="relative overflow-hidden rounded-2xl bg-slate-900 select-none touch-none cursor-grab active:cursor-grabbing shadow-inner"
              style={{ width: VIEW_SIZE, height: VIEW_SIZE }}
            >
              {imgEl && (
                <img
                  src={imgUrl}
                  alt="Crop preview"
                  draggable={false}
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    width: drawW,
                    height: drawH,
                    maxWidth: 'none',
                    maxHeight: 'none',
                    transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) rotate(${rotation}deg)`,
                    transformOrigin: 'center center',
                    pointerEvents: 'none',
                  }}
                />
              )}

              {/* Circular mask ring overlay */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.52)',
                  borderRadius: '9999px',
                  border: '2.5px solid rgba(255, 255, 255, 0.92)',
                }}
              />
            </div>

            <div className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--hs-muted)' }}>
              <Move className="w-3.5 h-3.5" />
              <span>Drag photo to center your face · {Math.round(dispW)}×{Math.round(dispH)}px</span>
            </div>
          </div>

          {/* Zoom In / Out Slider + Rotate + Reset */}
          <div className="space-y-3 p-3.5 rounded-xl border" style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}>
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Zoom</span>
              <span className="font-mono-num" style={{ color: 'var(--hs-saffron)' }}>{Math.round(zoom * 100)}%</span>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => applyZoom(zoom - 0.15)}
                disabled={zoom <= 1}
                className="w-8 h-8 rounded-lg border flex items-center justify-center disabled:opacity-40 hover:opacity-80 shrink-0"
                style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                title="Zoom Out"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="range"
                min={1}
                max={3.5}
                step={0.05}
                value={zoom}
                onChange={(e) => applyZoom(Number(e.target.value))}
                className="flex-1 accent-[var(--hs-saffron)] cursor-pointer"
                aria-label="Zoom level"
              />
              <button
                type="button"
                onClick={() => applyZoom(zoom + 0.15)}
                disabled={zoom >= 3.5}
                className="w-8 h-8 rounded-lg border flex items-center justify-center disabled:opacity-40 hover:opacity-80 shrink-0"
                style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)' }}
                title="Zoom In"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <Button size="sm" variant="outline" onClick={rotate90}>
                <RotateCw className="w-3.5 h-3.5" /> Rotate 90°
              </Button>
              <Button size="sm" variant="outline" onClick={reset}>
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </Button>
            </div>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="outline" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
            <Button variant="saffron" loading={busy} onClick={handleSave}>
              <Check className="w-4 h-4" /> Save Photo
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
