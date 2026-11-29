export function SetupNotice() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-6 text-center">
      <p className="eyebrow self-center">Configuração pendente</p>
      <h1 className="display text-3xl">Quase lá</h1>
      <p className="text-cocoa">
        As variáveis de ambiente do Supabase ainda não foram configuradas. Copie o arquivo{' '}
        <code className="rounded bg-porcelain px-1">.env.example</code> para{' '}
        <code className="rounded bg-porcelain px-1">.env.local</code> e preencha os valores (veja o README).
      </p>
    </main>
  );
}
