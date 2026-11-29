'use client';
import { useActionState, useEffect, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Loader2 } from 'lucide-react';
import type { ActionResult } from '@/lib/errors';

type Action = (prev: ActionResult<unknown> | null, form: FormData) => Promise<ActionResult<unknown>>;

/** Formulário que chama uma Server Action e mostra o resultado. */
export function ActionForm({ action, children, className = '', resetOnSuccess = false, onSuccess, successMessage }: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
  successMessage?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const [showOk, setShowOk] = useState(false);
  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.();
      setShowOk(true);
      const t = setTimeout(() => setShowOk(false), 3000);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form ref={ref} action={formAction} className={className} aria-busy={pending}>
      {children}
      {state && !state.ok && <p role="alert" className="mt-3 rounded-xl bg-blush/40 px-3 py-2 text-sm text-ink">{state.error}</p>}
      {showOk && state?.ok && (
        <p role="status" className="mt-3 rounded-xl bg-[#e6efe6] px-3 py-2 text-sm text-[#3f6b44]">{state.message ?? successMessage ?? 'Salvo.'}</p>
      )}
    </form>
  );
}

export function SubmitButton({ children, className = 'btn-primary', pendingText }: { children: React.ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending && <Loader2 className="size-4 animate-spin" />}
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

/** Botão que pede confirmação em dois toques antes de enviar o formulário. */
export function ConfirmSubmit({ children, confirmText = 'Toque de novo para confirmar', className = 'btn-outline btn-sm' }: {
  children: React.ReactNode; confirmText?: string; className?: string;
}) {
  const [armed, setArmed] = useState(false);
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type={armed ? 'submit' : 'button'}
      disabled={pending}
      onClick={(e) => {
        if (!armed) {
          e.preventDefault();
          setArmed(true);
        }
      }}
      className={`${className} ${armed ? '!border-rose-deep !bg-rose-deep !text-white' : ''}`}
    >
      {pending && <Loader2 className="size-3.5 animate-spin" />}
      {armed ? confirmText : children}
    </button>
  );
}
