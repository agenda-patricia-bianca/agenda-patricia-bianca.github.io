import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import '@fontsource-variable/playfair-display';
import '@fontsource-variable/playfair-display/wght-italic.css';
import '@fontsource/great-vibes';
import '@fontsource-variable/jost';
import './globals.css';

const SITE_URL = (() => {
  try {
    return new URL(process.env.SITE_URL ?? 'http://localhost:3000');
  } catch {
    return new URL('http://localhost:3000');
  }
})();

const TITLE = 'Patrícia Bianca · Nail Designer';
const DESCRIPTION = 'Nail designer Patrícia Bianca em Cajamar (SP): alongamento de unhas, manicure e pedicure. Conheça os procedimentos, os valores e agende seu horário online.';

export const metadata: Metadata = {
  metadataBase: SITE_URL,
  title: { default: TITLE, template: '%s · Patrícia Bianca' },
  description: DESCRIPTION,
  applicationName: 'Patrícia Bianca',
  formatDetection: { telephone: false },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    siteName: 'Patrícia Bianca',
    title: TITLE,
    description: DESCRIPTION,
    url: '/',
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: '#FCF2EA',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Ler o cabeçalho torna as páginas dinâmicas — necessário para o nonce da CSP.
  await headers();
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh">
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:text-ivory">
          Pular para o conteúdo
        </a>
        {children}
      </body>
    </html>
  );
}
