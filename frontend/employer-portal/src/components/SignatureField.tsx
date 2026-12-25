import React, { useRef, useState } from 'react';
import { PenTool, Trash2, Upload } from 'lucide-react';
import { Button, Input, useToast } from '@hiresphere/shared-ui';

interface SignatureFieldProps {
  label: string;
  name: string;
  title: string;
  signatureDataUrl?: string | null;
  onChange: (patch: { name?: string; title?: string; signatureDataUrl?: string | null }) => void;
}

export const SignatureField: React.FC<SignatureFieldProps> = ({
  label,
  name,
  title,
  signatureDataUrl,
  onChange,
}) => {
  const { toast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [padOpen, setPadOpen] = useState(false);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (e.currentTarget.width / rect.width),
      y: (e.clientY - rect.top) * (e.currentTarget.height / rect.height),
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = getPos(e);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setDrawing(true);
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleUp = () => {
    setDrawing(false);
  };

  const clearCanvas = () => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (c && ctx) ctx.clearRect(0, 0, c.width, c.height);
  };

  const saveCanvas = () => {
    const c = canvasRef.current;
    if (!c) return;
    onChange({ signatureDataUrl: c.toDataURL('image/png') });
    setPadOpen(false);
    toast(`${label} saved!`, 'success');
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Please upload a PNG, JPG, or WEBP signature image.', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast('Signature image must be under 2 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onChange({ signatureDataUrl: String(reader.result || '') });
      toast(`${label} uploaded!`, 'success');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div
      className="p-4 rounded-xl border space-y-3"
      style={{ backgroundColor: 'var(--hs-surface-alt)', borderColor: 'var(--hs-border)' }}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <strong className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--hs-ink)' }}>
          {label}
        </strong>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPadOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold hover:opacity-80"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
          >
            <PenTool className="w-3 h-3" /> {padOpen ? 'Close Pad' : 'Draw'}
          </button>
          <label
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer hover:opacity-80"
            style={{ backgroundColor: 'var(--hs-surface-solid)', borderColor: 'var(--hs-border)', color: 'var(--hs-ink)' }}
          >
            <Upload className="w-3 h-3" /> Upload
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleFile} />
          </label>
          {signatureDataUrl && (
            <button
              type="button"
              onClick={() => onChange({ signatureDataUrl: null })}
              className="p-1 rounded-lg border text-rose-500 hover:bg-rose-50"
              style={{ borderColor: 'var(--hs-border)', backgroundColor: 'var(--hs-surface-solid)' }}
              title="Remove signature"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-2.5">
        <Input label="Signatory Name" value={name} onChange={(e) => onChange({ name: e.target.value })} placeholder="Full name" />
        <Input label="Designation / Title" value={title} onChange={(e) => onChange({ title: e.target.value })} placeholder="e.g. Head of HR" />
      </div>

      {padOpen ? (
        <div className="space-y-2">
          <div className="rounded-xl border overflow-hidden bg-white" style={{ borderColor: '#cbd5e1' }}>
            <canvas
              ref={canvasRef}
              width={460}
              height={120}
              onPointerDown={handleDown}
              onPointerMove={handleMove}
              onPointerUp={handleUp}
              onPointerLeave={handleUp}
              className="w-full h-28 touch-none cursor-crosshair block"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span style={{ color: 'var(--hs-muted)' }}>Draw signature above using mouse or touch.</span>
            <div className="flex gap-1.5">
              <Button size="sm" variant="outline" onClick={clearCanvas}>Clear</Button>
              <Button size="sm" variant="saffron" onClick={saveCanvas}>Use Signature</Button>
            </div>
          </div>
        </div>
      ) : (
        <div
          className="h-20 rounded-xl border border-dashed flex items-center justify-center overflow-hidden px-4"
          style={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1' }}
        >
          {signatureDataUrl ? (
            <img src={signatureDataUrl} alt={label} className="max-h-16 max-w-full object-contain" />
          ) : (
            <span className="text-[11px] text-slate-400 font-semibold">No signature added yet — click Draw or Upload</span>
          )}
        </div>
      )}
    </div>
  );
};
