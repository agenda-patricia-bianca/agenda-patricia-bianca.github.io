import { ImageResponse } from 'next/og';

export const alt = 'Patrícia Bianca · Nail Designer';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Imagem de compartilhamento (sem fotos inventadas): apenas a marca, na paleta do site.
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          background: '#FCF2EA', color: '#171313', fontFamily: 'serif',
        }}
      >
        <div style={{ display: 'flex', width: 180, height: 180, borderRadius: 999, border: '2px solid #B58A3A', alignItems: 'center', justifyContent: 'center', fontSize: 72, letterSpacing: 6 }}>
          PB
        </div>
        <div style={{ marginTop: 48, fontSize: 76, letterSpacing: 18, textTransform: 'uppercase' }}>Patrícia Bianca</div>
        <div style={{ marginTop: 18, fontSize: 28, letterSpacing: 14, textTransform: 'uppercase', color: '#7D5F4E' }}>Nail designer</div>
        <div style={{ marginTop: 40, width: 120, height: 2, background: '#B58A3A' }} />
      </div>
    ),
    size,
  );
}
