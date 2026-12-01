/** Marca: nome em letra cursiva (como a arte da Patrícia) + "nail designer" em caixa alta dourada. */
export function Wordmark({ name, className = '', light = false }: { name: string; className?: string; light?: boolean }) {
  return (
    <span className={`inline-flex flex-col items-start leading-none ${className}`}>
      <span className={`font-script text-[1.9rem] leading-[0.9] ${light ? 'text-white' : 'text-ink'}`}>{name}</span>
      <span className={`mt-1 pl-0.5 font-display text-[0.55rem] font-medium tracking-[0.38em] uppercase ${light ? 'text-rose' : 'text-rose-deep'}`}>Nail designer</span>
    </span>
  );
}
