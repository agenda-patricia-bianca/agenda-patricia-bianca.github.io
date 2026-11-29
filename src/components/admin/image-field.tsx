'use client';
import { useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';

const MAX_SIDE = 2000;

/** Reduz a imagem no navegador (WebP, até 2000px) antes do envio — upload rápido e leve. */
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.86));
  if (!blob) return file;
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
}

export function ImageField({ name = 'image', current, label = 'Imagem', multiple = false, round = false }: {
  name?: string; current?: string | null; label?: string; multiple?: boolean; round?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [previews, setPreviews] = useState<string[]>(current ? [current] : []);
  const [busy, setBusy] = useState(false);
  const [removed, setRemoved] = useState(false);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setBusy(true);
    try {
      const out = await Promise.all(files.map(shrink));
      const dt = new DataTransfer();
      out.forEach((f) => dt.items.add(f));
      if (input.current) input.current.files = dt.files;
      setPreviews(out.map((f) => URL.createObjectURL(f)));
      setRemoved(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex flex-wrap items-center gap-3">
        {previews.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={src} alt="" className={`size-20 border border-line object-cover ${round ? 'rounded-full' : 'rounded-xl'}`} />
        ))}
        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-taupe/60 px-4 py-3 text-sm text-cocoa hover:bg-porcelain">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
          {previews.length ? 'Trocar' : multiple ? 'Escolher fotos' : 'Escolher foto'}
          <input ref={input} type="file" name={name} accept="image/jpeg,image/png,image/webp,image/avif" multiple={multiple}
            className="sr-only" onChange={onChange} />
        </label>
        {current && !multiple && !removed && (
          <button type="button" onClick={() => { setRemoved(true); setPreviews([]); if (input.current) input.current.value = ''; }}
            className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"><X className="size-3.5" /> Remover</button>
        )}
      </div>
      {removed && <input type="hidden" name={`${name}_remove`} value="1" />}
      <p className="mt-1.5 text-xs text-muted">JPG, PNG ou WebP. A foto é otimizada automaticamente.</p>
    </div>
  );
}
