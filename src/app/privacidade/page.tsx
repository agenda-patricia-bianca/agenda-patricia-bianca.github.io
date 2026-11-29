import type { Metadata } from 'next';
import Link from 'next/link';
import { isConfigured } from '@/lib/env';
import { getSettings } from '@/lib/public-data';
import { whatsappLink } from '@/lib/format';
import { SiteHeader } from '@/components/site/chrome';

export const metadata: Metadata = { title: 'Privacidade' };

export default async function PrivacyPage() {
  const settings = isConfigured() ? await getSettings() : null;
  const name = settings?.business_name ?? 'Patrícia Bianca';
  const wa = whatsappLink(settings?.whatsapp_number, 'Olá! Tenho uma solicitação sobre meus dados pessoais.');
  return (
    <>
      <SiteHeader settings={{ business_name: name }} minimal />
      <main id="conteudo" className="mx-auto max-w-2xl px-6 py-14 leading-relaxed text-cocoa">
        <p className="eyebrow">LGPD</p>
        <h1 className="display mt-3 text-3xl text-ink">Privacidade</h1>
        <div className="mt-8 space-y-6 text-[0.95rem]">
          <section>
            <h2 className="mb-2 font-medium text-ink">Quais dados coletamos</h2>
            <p>Somente o necessário para o agendamento: nome, telefone (WhatsApp) e, se você quiser, uma observação sobre o atendimento. Não pedimos CPF, endereço, e-mail nem dados de pagamento, e não é preciso criar conta.</p>
          </section>
          <section>
            <h2 className="mb-2 font-medium text-ink">Para que usamos</h2>
            <p>Para reservar seu horário, entrar em contato sobre ele (confirmação, remarcação ou cancelamento) e manter o histórico dos seus atendimentos. Seus dados não são vendidos nem compartilhados para publicidade.</p>
          </section>
          <section>
            <h2 className="mb-2 font-medium text-ink">Segurança</h2>
            <p>Os dados ficam em banco de dados protegido, acessível apenas pela profissional mediante login. Nenhuma cliente consegue ver dados de outra pessoa. O acesso ao seu agendamento pelo site é feito por um link exclusivo — não o compartilhe.</p>
          </section>
          <section>
            <h2 className="mb-2 font-medium text-ink">Seus direitos</h2>
            <p>Você pode pedir a qualquer momento para consultar, corrigir ou excluir seus dados. Registros financeiros de atendimentos realizados podem ser mantidos de forma anonimizada quando exigido por lei.{' '}
              {wa ? <>Faça sua solicitação pelo <a href={wa} target="_blank" rel="noopener noreferrer" className="text-rose-deep underline">WhatsApp</a>.</> : 'Faça sua solicitação diretamente com a profissional.'}
            </p>
          </section>
          <section>
            <h2 className="mb-2 font-medium text-ink">Cookies</h2>
            <p>O site público não usa cookies de rastreamento nem ferramentas de publicidade. As fontes e imagens são servidas pelo próprio site.</p>
          </section>
          <p className="text-sm">Responsável pelo tratamento: {name}.</p>
        </div>
        <Link href="/" className="btn-outline mt-10">Voltar</Link>
      </main>
    </>
  );
}
