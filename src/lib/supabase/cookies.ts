/** Endurece os cookies de sessão: não acessíveis por JavaScript, HTTPS em produção. */
export const hardenedCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
};
