import 'server-only';
import { UserError } from './errors';
import type { AdminContext } from './auth';

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' };

function sniff(buf: Uint8Array): string | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  const ascii = (a: number, b: number) => String.fromCharCode(...buf.slice(a, b));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (ascii(4, 8) === 'ftyp' && ascii(8, 12).startsWith('avi')) return 'image/avif';
  return null;
}

export function isFile(v: FormDataEntryValue | null): v is File {
  return typeof v === 'object' && v !== null && 'arrayBuffer' in v && (v as File).size > 0;
}

/** Valida (tipo real pelo conteúdo + tamanho) e envia ao bucket "media". Retorna URL pública e caminho. */
export async function uploadImage(ctx: AdminContext, file: File, folder: 'servicos' | 'galeria' | 'site') {
  if (file.size > MAX_BYTES) throw new UserError('A imagem passa de 4 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniff(bytes);
  if (!type || !TYPES[type]) throw new UserError('Formato de imagem não suportado.');
  const path = `${folder}/${crypto.randomUUID()}.${TYPES[type]}`;
  const { error } = await ctx.supabase.storage.from('media').upload(path, bytes, {
    contentType: type,
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw new UserError('Falha ao enviar a imagem.');
  const { data } = ctx.supabase.storage.from('media').getPublicUrl(path);
  return { url: data.publicUrl, path };
}

export async function removeImage(ctx: AdminContext, publicUrlOrPath: string | null | undefined) {
  if (!publicUrlOrPath) return;
  const marker = '/storage/v1/object/public/media/';
  const path = publicUrlOrPath.includes(marker) ? publicUrlOrPath.split(marker)[1] : publicUrlOrPath;
  if (path) await ctx.supabase.storage.from('media').remove([path]);
}
