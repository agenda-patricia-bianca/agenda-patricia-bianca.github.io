'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard, CalendarDays, Users, Sparkles, Clock4, Images, Settings2, ScrollText, Menu, X, LogOut, Plus, ExternalLink,
} from 'lucide-react';
import { logoutAction } from '@/app/admin/actions/auth';

const ITEMS = [
  { href: '/admin', label: 'Início', icon: LayoutDashboard },
  { href: '/admin/agenda', label: 'Agenda', icon: CalendarDays },
  { href: '/admin/clientes', label: 'Clientes', icon: Users },
  { href: '/admin/servicos', label: 'Serviços', icon: Sparkles, owner: true },
  { href: '/admin/horarios', label: 'Horários e bloqueios', icon: Clock4 },
  { href: '/admin/galeria', label: 'Galeria', icon: Images, owner: true },
  { href: '/admin/configuracoes', label: 'Configurações', icon: Settings2, owner: true },
  { href: '/admin/auditoria', label: 'Histórico de alterações', icon: ScrollText, owner: true },
];

export function AdminNav({ role, email }: { role: 'owner' | 'staff'; email: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const items = ITEMS.filter((i) => !i.owner || role === 'owner');
  const isActive = (href: string) => (href === '/admin' ? path === '/admin' : path.startsWith(href));
  const current = items.find((i) => isActive(i.href))?.label;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const nav = (
    <nav className="flex flex-col gap-1">
      <Link href="/admin/agendamentos/novo" className="btn-primary btn-sm mb-4 w-full"><Plus className="size-4" /> Novo agendamento</Link>
      {items.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} aria-current={isActive(href) ? 'page' : undefined}
          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${isActive(href) ? 'bg-ink text-ivory' : 'text-cocoa hover:bg-porcelain hover:text-ink'}`}>
          <Icon className="size-4" strokeWidth={1.6} /> {label}
        </Link>
      ))}
      <div className="mt-6 border-t border-line pt-4 text-xs text-muted">
        <p className="truncate px-3" title={email}>{email}</p>
        <p className="px-3">{role === 'owner' ? 'Proprietária' : 'Equipe'}</p>
        <Link href="/" target="_blank" className="mt-3 flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-cocoa hover:bg-porcelain">
          <ExternalLink className="size-4" strokeWidth={1.6} /> Ver site
        </Link>
        <form action={logoutAction}>
          <button type="submit" className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-cocoa hover:bg-porcelain">
            <LogOut className="size-4" strokeWidth={1.6} /> Sair
          </button>
        </form>
      </div>
    </nav>
  );

  return (
    <>
      {/* celular */}
      <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-ivory/90 px-4 backdrop-blur lg:hidden">
        <Link href="/admin" className="flex flex-col leading-none">
          <span className="display text-base">Patrícia Bianca</span>
          {current && <span className="mt-1 text-[0.6rem] tracking-[0.3em] text-taupe uppercase">{current}</span>}
        </Link>
        <button type="button" onClick={() => setOpen(true)} className="grid size-10 place-items-center rounded-full hover:bg-porcelain" aria-label="Abrir menu" aria-expanded={open}>
          <Menu className="size-5" />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu do painel">
          <button type="button" className="absolute inset-0 bg-ink/30 backdrop-blur-sm" onClick={() => setOpen(false)} aria-label="Fechar menu" />
          <div className="absolute inset-y-0 right-0 w-[82%] max-w-xs animate-fade-in overflow-y-auto bg-ivory p-5 shadow-soft">
            <div className="mb-5 flex justify-end">
              <button type="button" onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-full hover:bg-porcelain" aria-label="Fechar"><X className="size-5" /></button>
            </div>
            {nav}
          </div>
        </div>
      )}
      {/* computador */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto border-r border-line bg-white/60 p-5 lg:block">
        <Link href="/admin" className="mb-8 block">
          <span className="display block text-lg text-rose-deep">Patrícia Bianca</span>
          <span className="text-[0.58rem] tracking-[0.4em] text-taupe uppercase">Painel</span>
        </Link>
        {nav}
      </aside>
    </>
  );
}
