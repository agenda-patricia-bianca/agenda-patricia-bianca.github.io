'use client';
import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { registerPaymentAction } from '@/app/admin/actions/appointments';
import { formatBRL, parseMoney, spDate } from '@/lib/format';
import { ActionForm, SubmitButton } from './forms';

export function PaymentForm({ appointmentId, remaining }: { appointmentId: string; remaining: number }) {
  const [amount, setAmount] = useState(remaining > 0 ? remaining.toFixed(2).replace('.', ',') : '');
  const value = parseMoney(amount);
  const exceeds = value !== null && value > remaining + 0.004;

  return (
    <ActionForm action={registerPaymentAction.bind(null, appointmentId)} onSuccess={() => setAmount('')} successMessage="Pagamento registrado." className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="amount">Valor recebido</label>
          <input id="amount" name="amount" inputMode="decimal" required className="field" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />
        </div>
        <div>
          <label className="label" htmlFor="paid_on">Data</label>
          <input id="paid_on" name="paid_on" type="date" required max={spDate()} defaultValue={spDate()} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="method">Forma</label>
          <select id="method" name="method" className="field" defaultValue="pix" required>
            <option value="pix">Pix</option>
            <option value="dinheiro">Dinheiro</option>
            <option value="cartao">Cartão</option>
            <option value="outro">Outro</option>
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="pnotes">Observação <span className="normal-case tracking-normal text-muted">(opcional)</span></label>
        <input id="pnotes" name="notes" maxLength={300} className="field" placeholder="Ex.: sinal, restante na hora…" />
      </div>
      {exceeds && (
        <div className="space-y-3 rounded-xl border border-[#e8c9a0] bg-[#fbf0dc] p-4 text-sm">
          <p className="flex items-start gap-2"><ShieldAlert className="mt-0.5 size-4 shrink-0 text-[#8a6420]" />
            O valor passa {formatBRL((value ?? 0) - remaining)} do que falta pagar ({formatBRL(remaining)}). Só é possível registrar com autorização, que fica gravada no histórico.</p>
          <label className="flex items-center gap-2"><input type="checkbox" name="authorize" className="size-4 accent-rose-deep" /> Autorizo registrar valor acima do total</label>
          <input name="override_reason" maxLength={300} className="field" placeholder="Motivo (obrigatório)" />
        </div>
      )}
      <SubmitButton className="btn-primary" pendingText="Registrando…">Registrar pagamento</SubmitButton>
    </ActionForm>
  );
}
