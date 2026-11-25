import { describe, expect, it } from 'vitest'
import { contentMatches, maxBytesFor, safeFileName } from '../../server/utils/files'

const pad = (head: number[]) => Buffer.concat([Buffer.from(head), Buffer.alloc(16)])
const jpg = pad([0xFF, 0xD8, 0xFF, 0xE0])
const mp4 = Buffer.concat([Buffer.alloc(4), Buffer.from('ftypisom'), Buffer.alloc(8)])

describe('validação de anexos pelo conteúdo', () => {
  it('aceita quando o conteúdo confere com o tipo declarado', () => {
    expect(contentMatches(jpg, 'image/jpeg')).toBe(true)
    expect(contentMatches(mp4, 'video/mp4')).toBe(true)
    expect(contentMatches(mp4, 'video/quicktime')).toBe(true)
    expect(contentMatches(pad([0x1A, 0x45, 0xDF, 0xA3]), 'video/webm')).toBe(true)
  })
  it('recusa tipo falso ou conteúdo ativo', () => {
    expect(contentMatches(jpg, 'application/pdf')).toBe(false)
    expect(contentMatches(Buffer.from('<script>alert(1)</script>'), 'image/png')).toBe(false)
  })
  it('limites: 10 MB para foto/PDF e 100 MB para vídeo', () => {
    expect(maxBytesFor('image/png')).toBe(10 * 1024 * 1024)
    expect(maxBytesFor('video/mp4')).toBe(100 * 1024 * 1024)
  })
  it('limpa o nome do arquivo', () => {
    expect(safeFileName('../x/foto casa.JPG', 'jpg')).toBe('foto casa.JPG')
  })
})
