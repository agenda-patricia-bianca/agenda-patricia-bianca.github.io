'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <h1 className="display text-2xl">Algo não saiu como esperado</h1>
      <p className="mt-4 text-cocoa">Tente novamente em instantes.</p>
      <button type="button" onClick={reset} className="btn-primary mt-8">Tentar de novo</button>
    </main>
  );
}
