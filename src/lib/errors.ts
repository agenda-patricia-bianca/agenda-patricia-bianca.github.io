// Traduz os códigos de erro levantados pelo banco para mensagens amigáveis.
const MESSAGES: Record<string, string> = {
  SLOT_UNAVAILABLE: 'Esse horário não está mais disponível. Escolha outro, por favor.',
  PIX_NOT_EXPECTED: 'Este agendamento não está aguardando o Pix do sinal.',
  BOOKING_DISABLED: 'A agenda online está temporariamente fechada. Fale com a gente pelo WhatsApp.',
  CONSENT_REQUIRED: 'Para continuar, confirme que concorda com o uso dos seus dados para o agendamento.',
  INVALID_NAME: 'Informe seu nome (mínimo de 2 letras).',
  INVALID_PHONE: 'Informe um telefone válido com DDD.',
  INVALID_NOTES: 'A observação pode ter no máximo 500 caracteres.',
  SERVICE_UNAVAILABLE: 'Esse procedimento não está disponível para agendamento.',
  TOO_MANY_ACTIVE: 'Você já tem 3 agendamentos em aberto. Fale com a gente pelo WhatsApp para marcar mais.',
  NOT_FOUND: 'Agendamento não encontrado.',
  CANCEL_NOT_ALLOWED: 'Este agendamento não pode ser cancelado pelo site.',
  CANCEL_TOO_LATE: 'O prazo para cancelar pelo site já passou. Fale com a gente pelo WhatsApp.',
  RESCHEDULE_NOT_ALLOWED: 'Este agendamento não pode ser remarcado pelo site.',
  RESCHEDULE_TOO_LATE: 'O prazo para remarcar pelo site já passou. Fale com a gente pelo WhatsApp.',
  OVERPAYMENT: 'O valor ultrapassa o que falta pagar. Para registrar mesmo assim, marque a autorização e informe o motivo.',
  OVERRIDE_REASON_REQUIRED: 'Informe o motivo (mínimo 5 caracteres) para autorizar valor acima do total.',
  TOTAL_BELOW_PAID: 'O novo valor total é menor do que já foi pago. Estorne um pagamento antes.',
  VOID_REASON_REQUIRED: 'Informe o motivo do estorno (mínimo 5 caracteres).',
  PAYMENT_ALREADY_VOIDED: 'Este pagamento já foi estornado.',
  INVALID_AMOUNT: 'Informe um valor válido.',
  INVALID_DATE: 'Data de recebimento inválida.',
  INVALID_PRICE: 'Valor inválido.',
  INVALID_STATUS: 'Situação inválida.',
  CLIENT_NOT_FOUND: 'Cliente não encontrada.',
  CLIENT_HAS_FUTURE_APPOINTMENTS: 'A cliente tem agendamentos futuros. Cancele-os antes de anonimizar.',
  HOURS_OVERLAP: 'Esse intervalo se sobrepõe a outro já cadastrado no mesmo dia.',
  FORBIDDEN: 'Você não tem permissão para esta ação.',
  RATE_LIMITED: 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.',
};

export function friendlyError(err: unknown, fallback = 'Não foi possível concluir. Tente novamente.') {
  const text = typeof err === 'string' ? err : (err as { message?: string; code?: string })?.message ?? '';
  const code = (err as { code?: string })?.code;
  for (const key of Object.keys(MESSAGES)) if (text.includes(key)) return MESSAGES[key];
  if (code === '23505') return 'Já existe um registro com esses dados (ex.: telefone já cadastrado).';
  if (code === '42501') return MESSAGES.FORBIDDEN;
  if (code === '23514') return 'Algum campo está fora do formato permitido.';
  return fallback;
}

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

/** Erro com mensagem já pronta para a usuária. */
export class UserError extends Error {}

export function actionError(e: unknown) {
  return e instanceof UserError ? e.message : friendlyError(e);
}
