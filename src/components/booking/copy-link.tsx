'use client';
import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

export function CopyLink() {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn-outline btn-sm"
      onClick={async () => {
        const url = window.location.href.split('?')[0];
        try {
          await navigator.clipboard.writeText(url);
          setDone(true);
          setTimeout(() => setDone(false), 2500);
        } catch {
          window.prompt('Copie o link do seu agendamento:', url);
        }
      }}>
      {done ? <><Check className="size-3.5" /> Link copiado</> : <><Copy className="size-3.5" /> Copiar link</>}
    </button>
  );
}
