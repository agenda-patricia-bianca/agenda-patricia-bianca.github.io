import { Flower2 } from 'lucide-react';

/** Marca: flor em círculo rosa + nome em minúsculas (estilo do perfil no Instagram). */
export function Wordmark({ name, className = '', light = false }: { name: string; className?: string; light?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full ${light ? 'bg-white/15 text-white' : 'bg-gradient-to-br from-hot to-rose-deep text-white shadow-pink'}`}>
        <Flower2 className="size-[1.1rem]" strokeWidth={1.8} />
      </span>
      <span className={`font-display text-[1.15rem] leading-none font-bold tracking-tight lowercase ${light ? 'text-white' : 'text-ink'}`}>{name}</span>
    </span>
  );
}
