// Utilitários de apresentação do site público (sem acesso a dados).

/** Só aceita links https válidos; qualquer outra coisa vira null (não renderiza). */
export function safeHttpsUrl(value: string | null | undefined): string | null {
  const v = (value ?? '').trim();
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Texto não vazio (após remover espaços) ou null. */
export function text(value: string | null | undefined): string | null {
  const v = (value ?? '').trim();
  return v ? v : null;
}

/** Nome de usuário exibível a partir do link do Instagram. */
export function instagramHandle(url: string | null): string | null {
  if (!url) return null;
  try {
    const seg = new URL(url).pathname.split('/').filter(Boolean)[0];
    return seg && /^[A-Za-z0-9._]{1,30}$/.test(seg) ? `@${seg}` : null;
  } catch {
    return null;
  }
}

export type Rule = { number: string | null; title: string | null; body: string };

/**
 * Organiza o texto livre das regras (cadastrado no painel) em itens.
 * Aceita "1. Título: texto" separados por linha em branco ou por linha.
 * Parágrafos sem número ficam como notas (ex.: agradecimento final).
 */
export function parseRules(raw: string | null | undefined): { rules: Rule[]; notes: string[] } {
  const src = (raw ?? '').replace(/\r\n/g, '\n').trim();
  if (!src) return { rules: [], notes: [] };
  const lines = src.split('\n');
  const blocks: string[] = [];
  let cur: string[] = [];
  const flush = () => {
    const b = cur.join('\n').trim();
    if (b) blocks.push(b);
    cur = [];
  };
  for (const line of lines) {
    if (!line.trim()) flush();
    else if (/^\s*\d{1,2}\s*[.)\-–]\s+/.test(line) && cur.length) {
      flush();
      cur.push(line);
    } else cur.push(line);
  }
  flush();

  const rules: Rule[] = [];
  const notes: string[] = [];
  for (const b of blocks) {
    const m = b.match(/^\s*(\d{1,2})\s*[.)\-–]\s+([\s\S]+)$/);
    if (!m) {
      notes.push(b);
      continue;
    }
    const content = m[2].trim();
    const t = content.match(/^([^:\n]{2,60}):\s+([\s\S]+)$/);
    rules.push(t ? { number: m[1], title: t[1].trim(), body: t[2].trim() } : { number: m[1], title: null, body: content });
  }
  return { rules, notes };
}
