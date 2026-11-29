import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { hardenedCookie } from '@/lib/supabase/cookies';

function buildCsp(nonce: string, https: boolean) {
  const isDev = process.env.NODE_ENV !== 'production';
  let supabaseOrigin = '';
  try {
    supabaseOrigin = new URL(process.env.SUPABASE_URL ?? '').origin;
  } catch {}
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? ` 'unsafe-eval'` : ''}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: ${supabaseOrigin}`.trim(),
    `font-src 'self' data:`,
    `connect-src 'self'${isDev ? ' ws:' : ''}`,
    `frame-ancestors 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `object-src 'none'`,
    ...(https ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}

export async function middleware(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce, req.nextUrl.protocol === 'https:');
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  let res = NextResponse.next({ request: { headers: requestHeaders } });
  const { pathname } = req.nextUrl;

  if (pathname.startsWith('/admin') && process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) {
    // Renova a sessão (token curto) e barra quem não está logada.
    const supabase = createServerClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: { headers: requestHeaders } });
          list.forEach(({ name, value, options }) => res.cookies.set(name, value, { ...options, ...hardenedCookie }));
        },
      },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user && pathname !== '/admin/login') {
      const url = req.nextUrl.clone();
      url.pathname = '/admin/login';
      url.search = '';
      const redirect = NextResponse.redirect(url);
      redirect.headers.set('Content-Security-Policy', csp);
      return redirect;
    }
  }

  res.headers.set('Content-Security-Policy', csp);
  return res;
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt|.*\\.(?:png|jpg|jpeg|svg|webp|avif|woff2?)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
