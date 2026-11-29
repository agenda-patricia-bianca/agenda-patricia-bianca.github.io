'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Entrada suave ao rolar a página. O conteúdo é renderizado VISÍVEL no servidor
 * (bom para SEO e para quem não tem JavaScript); só os blocos ainda fora da tela
 * são escondidos e revelados ao rolar. Respeita "reduzir movimento".
 */
export function Reveal({ children, className = '', delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'static' | 'hidden' | 'shown'>('static');

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return; // já visível: não anima
    setState('hidden');
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setState('shown');
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const motion = state === 'static' ? '' : `transition-all duration-[900ms] ease-[cubic-bezier(.2,.7,.2,1)] ${state === 'hidden' ? 'translate-y-4 opacity-0' : 'translate-y-0 opacity-100'}`;
  return (
    <div ref={ref} className={`${className} ${motion}`} style={state === 'shown' ? { transitionDelay: `${delay}ms` } : undefined}>
      {children}
    </div>
  );
}
