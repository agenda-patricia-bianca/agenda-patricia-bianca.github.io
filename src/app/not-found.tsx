import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <p className="eyebrow">404</p>
      <h1 className="display mt-3 text-3xl">Página não encontrada</h1>
      <p className="mt-4 text-cocoa">O link pode ter expirado ou estar incompleto.</p>
      <Link href="/" className="btn-primary mt-8">Ir para o início</Link>
    </main>
  );
}
