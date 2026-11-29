'use client';
import { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { NavItem } from './chrome';

/** Menu do celular: só renderiza os links quando aberto; fecha com Esc ou ao escolher. */
export function MobileMenu({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="md:hidden">
      <button ref={button} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="menu-celular"
        className="grid size-10 place-items-center rounded-full text-ink transition hover:bg-porcelain" aria-label={open ? 'Fechar menu' : 'Abrir menu'}>
        {open ? <X className="size-5" strokeWidth={1.6} /> : <Menu className="size-5" strokeWidth={1.6} />}
      </button>
      {open && (
        <div id="menu-celular" className="absolute inset-x-0 top-16 animate-fade-in border-b border-line bg-white px-5 pt-2 pb-6 shadow-soft">
          <ul className="divide-y divide-line">
            {items.map((n) => (
              <li key={n.href}>
                <a href={n.href} onClick={() => setOpen(false)}
                  className="flex items-center justify-between py-4 font-display text-xl font-semibold text-ink transition hover:text-rose-deep">
                  {n.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
