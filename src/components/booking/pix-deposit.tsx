'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, CheckCircle2, Copy, Hourglass, Loader2, QrCode } from 'lucide-react';
import { reportPixAction } from '@/app/agendar/actions';

type Props = {
  token: string;
  amount: string;
  /** Código "copia e cola" (null se faltar nome/cidade do recebedor). */
  code: string | null;
  keyLabel: string;
  keyDisplay: string;
  keyValue: string;
  holder: string | null;
  state: 'waiting' | 'reported' | 'not_found';
};

export function PixDeposit({ token, amount, code, keyLabel, keyDisplay, keyValue, holder, state }: Props) {
  const router = useRouter();
  const [copied, setCopied] = useState<'code' | 'key' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  async function copy(what: 'code' | 'key', value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      setTimeout(() => setCopied(null), 2500);
    } catch {
      window.prompt('Copie o código abaixo:', value);
    }
  }

  function report() {
    start(async () => {
      setError(null);
      try {
        const r = await reportPixAction(token);
        if (r.ok) router.refresh();
        else setError(r.error ?? 'Não foi possível enviar o aviso.');
      } catch {
        setError('Não foi possível enviar agora. Confira sua conexão e tente de novo.');
      }
    });
  }

  if (state === 'reported') {
    return (
      <section aria-labelledby="pix-title" className="card mt-6 animate-fade-up p-5 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-[#e6efe6] text-[#4d7a52]"><CheckCircle2 className="size-6" strokeWidth={1.5} /></div>
        <h2 id="pix-title" className="display mt-3 text-lg">Aviso do Pix enviado</h2>
        <p className="mt-2 text-sm leading-relaxed text-cocoa">
          Obrigada! Agora é só aguardar: a profissional confere o Pix do sinal de <strong className="font-medium text-ink">{amount}</strong> e confirma o seu horário.
        </p>
      </section>
    );
  }

  return (
    <section aria-labelledby="pix-title" className="card mt-6 animate-fade-up overflow-hidden">
      <div className="bg-porcelain/60 px-5 py-4">
        <h2 id="pix-title" className="flex items-center gap-2 font-medium text-ink"><QrCode className="size-4 text-rose-deep" aria-hidden /> Sinal pelo Pix</h2>
        <p className="mt-1 text-sm text-cocoa">Para garantir o seu horário, faça o Pix do sinal. O valor é descontado do total do procedimento.</p>
      </div>
      <div className="space-y-4 p-5 text-sm">
        {state === 'not_found' && (
          <p role="alert" className="flex gap-2 rounded-xl bg-[#fbf0dc] p-3 text-[#6e5019]">
            <Hourglass className="mt-0.5 size-4 shrink-0" aria-hidden />
            A profissional ainda não localizou o seu Pix. Confira o comprovante no app do banco e, se já pagou, toque de novo em “Já fiz o Pix” ou fale pelo WhatsApp.
          </p>
        )}
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-muted">Valor do sinal</span>
          <span className="font-display text-2xl font-medium tabular-nums">{amount}</span>
        </div>

        {code && (
          <div>
            <p className="label">Pix copia e cola</p>
            <p className="rounded-xl border border-line bg-ivory p-3 font-mono text-[0.7rem] leading-relaxed break-all text-cocoa select-all">{code}</p>
            <button type="button" className="btn-primary mt-3 w-full py-3.5" onClick={() => copy('code', code)}>
              {copied === 'code' ? <><Check className="size-4" /> Código copiado</> : <><Copy className="size-4" /> Copiar código Pix</>}
            </button>
            <p className="mt-2 text-xs text-muted">No app do seu banco, escolha <strong className="font-medium">Pix → Pix copia e cola</strong> e cole o código. O valor já vem preenchido.</p>
          </div>
        )}

        <div className={code ? 'border-t border-line pt-4' : ''}>
          <p className="label">{code ? 'Ou use a chave Pix' : 'Chave Pix'}</p>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white p-3">
            <div className="min-w-0">
              <p className="text-xs text-muted">{keyLabel}</p>
              <p className="truncate font-medium">{keyDisplay}</p>
              {holder && <p className="truncate text-xs text-muted">{holder}</p>}
            </div>
            <button type="button" className="btn-outline btn-sm shrink-0" onClick={() => copy('key', keyValue)}>
              {copied === 'key' ? <><Check className="size-3.5" /> Copiada</> : <><Copy className="size-3.5" /> Copiar</>}
            </button>
          </div>
        </div>

        {error && <p role="alert" className="rounded-xl bg-blush/40 p-3">{error}</p>}
        <button type="button" disabled={pending} onClick={report}
          className="btn w-full bg-[#2f6b3a] py-4 text-white hover:bg-[#25572e] disabled:opacity-60">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />} Já fiz o Pix
        </button>
        <p className="text-center text-xs text-muted">Toque depois de pagar. A profissional recebe o aviso e confirma o seu horário.</p>
      </div>
    </section>
  );
}
