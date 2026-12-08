import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { devices, type DeviceDefinition } from '@everyscreen/devices';
import { getFinish, measure, render, renderToBlob, type RenderOptions } from '@everyscreen/engine';

/** Preview is drawn smaller for speed; export always renders at full scale. */
const PREVIEW_MAX_PX = 1400;

const BACKGROUNDS: { label: string; value: string | null }[] = [
  { label: 'Transparent', value: null },
  { label: 'White', value: '#ffffff' },
  { label: 'Light gray', value: '#eef0f3' },
  { label: 'Ink', value: '#16181d' },
];

export function App() {
  const [device, setDevice] = useState<DeviceDefinition>(devices[0]!);
  const [finishId, setFinishId] = useState<string>(devices[0]!.finishes[0]!.id);
  const [background, setBackground] = useState<string | null>(null);
  const [shadow, setShadow] = useState(true);
  const [fit, setFit] = useState<'cover' | 'contain'>('cover');
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [dragging, setDragging] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const options: RenderOptions = { finish: finishId, background, shadow, fit };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const full = measure(device, options);
    const scale = Math.min(1, PREVIEW_MAX_PX / Math.max(full.width, full.height));
    const size = measure(device, { ...options, scale });
    canvas.width = size.width;
    canvas.height = size.height;
    render(ctx, device, image, { ...options, scale });
  }, [device, finishId, background, shadow, fit, image]);

  const loadFile = useCallback(async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('That file is not an image.');
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      setImage((old) => {
        old?.close();
        return bitmap;
      });
      setError(null);
    } catch {
      setError('Could not read that image.');
    }
  }, []);

  // Paste a screenshot from the clipboard anywhere on the page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'));
      if (item) void loadFile(item.getAsFile());
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadFile]);

  const selectDevice = (d: DeviceDefinition) => {
    setDevice(d);
    setFinishId(getFinish(d, finishId).id);
  };

  const exportPng = async () => {
    setExporting(true);
    try {
      const blob = await renderToBlob(device, image, options);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `everyscreen-${device.id}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const full = measure(device, options);
  const screenMismatch =
    image && Math.abs(image.width / image.height - device.screen.width / device.screen.height) > 0.02;

  return (
    <div className="flex h-dvh flex-col bg-zinc-50 text-zinc-900 md:flex-row">
      <aside className="flex w-full shrink-0 flex-col gap-6 overflow-y-auto border-zinc-200 bg-white p-5 md:w-72 md:border-r">
        <header>
          <h1 className="text-lg font-semibold tracking-tight">EveryScreen</h1>
          <p className="text-sm text-zinc-500">by MoeD · free, no signup, no watermark</p>
        </header>

        <Section title="Device">
          <div className="flex flex-col gap-1">
            {devices.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => selectDevice(d)}
                className={`rounded-md px-3 py-2 text-left text-sm transition-colors ${
                  d.id === device.id ? 'bg-zinc-900 text-white' : 'hover:bg-zinc-100'
                }`}
              >
                {d.name}
                <span className={`block text-xs ${d.id === device.id ? 'text-zinc-400' : 'text-zinc-500'}`}>
                  {d.screen.width} × {d.screen.height}
                </span>
              </button>
            ))}
          </div>
        </Section>

        <Section title="Finish">
          <div className="flex flex-wrap gap-2">
            {device.finishes.map((f) => (
              <button
                key={f.id}
                type="button"
                title={f.name}
                aria-label={f.name}
                aria-pressed={f.id === finishId}
                onClick={() => setFinishId(f.id)}
                className={`size-8 rounded-full border border-zinc-300 ${
                  f.id === finishId ? 'ring-2 ring-accent ring-offset-2' : ''
                }`}
                style={{ background: f.frame }}
              />
            ))}
          </div>
        </Section>

        <Section title="Background">
          <select
            value={background ?? ''}
            onChange={(e) => setBackground(e.target.value || null)}
            className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm"
          >
            {BACKGROUNDS.map((b) => (
              <option key={b.label} value={b.value ?? ''}>
                {b.label}
              </option>
            ))}
          </select>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={shadow} onChange={(e) => setShadow(e.target.checked)} />
            Drop shadow
          </label>
        </Section>

        <Section title="Screenshot">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-100"
          >
            {image ? 'Replace image' : 'Choose image'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void loadFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <div className="mt-3 flex gap-1 rounded-md bg-zinc-100 p-1 text-sm">
            {(['cover', 'contain'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFit(f)}
                className={`flex-1 rounded px-2 py-1 capitalize ${fit === f ? 'bg-white shadow-sm' : 'text-zinc-600'}`}
              >
                {f === 'cover' ? 'Fill' : 'Fit'}
              </button>
            ))}
          </div>
          {screenMismatch && (
            <p className="mt-2 text-xs text-amber-700">
              Image shape differs from this screen; {fit === 'cover' ? 'edges will be cropped' : 'black bars will show'}.
            </p>
          )}
        </Section>

        <div className="mt-auto flex flex-col gap-2">
          <button
            type="button"
            onClick={exportPng}
            disabled={exporting}
            className="rounded-md bg-accent px-3 py-2.5 text-sm font-medium text-white hover:brightness-110 disabled:opacity-60"
          >
            {exporting ? 'Exporting…' : 'Download PNG'}
          </button>
          <p className="text-center text-xs text-zinc-500">
            {full.width} × {full.height} px
          </p>
        </div>
      </aside>

      <main
        className={`relative flex min-h-0 flex-1 items-center justify-center p-6 md:p-10 ${
          background === null ? 'checker' : ''
        }`}
        style={background ? { background } : undefined}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void loadFile(e.dataTransfer.files[0]);
        }}
      >
        <canvas ref={canvasRef} className="max-h-full max-w-full object-contain" />

        {!image && (
          <p className="pointer-events-none absolute bottom-6 rounded-full bg-white/90 px-4 py-2 text-sm text-zinc-600 shadow-sm">
            Drop, paste or choose a screenshot
          </p>
        )}
        {error && (
          <p role="alert" className="absolute top-6 rounded-md bg-red-50 px-4 py-2 text-sm text-red-700 shadow-sm">
            {error}
          </p>
        )}
        {dragging && (
          <div className="pointer-events-none absolute inset-3 rounded-xl border-2 border-dashed border-accent bg-accent/5" />
        )}
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-medium text-zinc-700">{title}</h2>
      {children}
    </section>
  );
}
