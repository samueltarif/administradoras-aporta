// Validação de anexos pelo conteúdo (assinatura binária), não pelo nome ou tipo informado.
const ascii = (b: Buffer, from: number, to: number) => b.subarray(from, to).toString('latin1')

const SIGNATURES: { mime: string, test: (b: Buffer) => boolean }[] = [
  { mime: 'image/jpeg', test: b => b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF },
  { mime: 'image/png', test: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) },
  { mime: 'image/webp', test: b => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP' },
  { mime: 'application/pdf', test: b => ascii(b, 0, 5) === '%PDF-' },
  // MP4 e MOV (iPhone) usam o mesmo contêiner: "ftyp" na posição 4.
  { mime: 'video/mp4', test: b => ascii(b, 4, 8) === 'ftyp' },
  { mime: 'video/webm', test: b => b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3 },
]

/** Tipos aceitos (informados pelo navegador) e a extensão gravada no R2. */
export const ALLOWED_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
}
export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024
/** Quantos bytes iniciais bastam para reconhecer qualquer assinatura acima. */
export const SIGNATURE_BYTES = 16

export const maxBytesFor = (mime: string) => (mime.startsWith('video/') ? MAX_VIDEO_BYTES : MAX_FILE_BYTES)
/** MOV e MP4 compartilham a assinatura; os demais tipos são comparados como estão. */
const family = (mime: string) => (mime === 'video/quicktime' ? 'video/mp4' : mime)

export function detectMime(data: Buffer): string | null {
  return data.length >= 12 ? SIGNATURES.find(s => s.test(data))?.mime ?? null : null
}

/** O conteúdo real do arquivo confere com o tipo declarado? */
export function contentMatches(data: Buffer, declaredMime: string): boolean {
  const detected = detectMime(data)
  return !!detected && family(detected) === family(declaredMime)
}

export function safeFileName(name: string | undefined, ext: string): string {
  const base = (name ?? 'arquivo').split(/[\\/]/).pop() ?? 'arquivo'
  const clean = base.normalize('NFC').replace(/[^\p{L}\p{N}._ -]/gu, '_').replace(/\.+$/, '').slice(0, 120) || 'arquivo'
  return clean.toLowerCase().endsWith(`.${ext}`) ? clean : `${clean}.${ext}`
}
