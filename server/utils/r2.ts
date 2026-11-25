import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import type { H3Event } from 'h3'

// Armazenamento de mídia no Cloudflare R2 (compatível com S3). O bucket é PRIVADO:
// o navegador só fala com ele por links temporários que este servidor assina depois de checar a permissão.
let client: S3Client | undefined

function config(event: H3Event) {
  const c = useRuntimeConfig(event)
  if (!c.r2AccountId || !c.r2AccessKeyId || !c.r2SecretAccessKey || !c.r2Bucket) {
    throw createError({ statusCode: 503, statusMessage: 'Armazenamento de arquivos não configurado' })
  }
  return c
}

function r2(event: H3Event) {
  const c = config(event)
  client ??= new S3Client({
    region: 'auto',
    // Links no formato https://<conta>.r2.cloudflarestorage.com/<bucket>/<arquivo>: é a origem liberada na CSP do portal.
    forcePathStyle: true,
    endpoint: `https://${c.r2AccountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: c.r2AccessKeyId, secretAccessKey: c.r2SecretAccessKey },
  })
  return client
}

const bucket = (event: H3Event) => config(event).r2Bucket

/** Link para o navegador enviar UM arquivo, com tipo e tamanho travados na assinatura. */
export function presignUpload(event: H3Event, key: string, contentType: string, size: number, seconds = 300) {
  return getSignedUrl(r2(event), new PutObjectCommand({
    Bucket: bucket(event), Key: key, ContentType: contentType, ContentLength: size,
  }), { expiresIn: seconds })
}

/** Link de download de curta duração (o nome do arquivo vai no cabeçalho de resposta). */
export function presignDownload(event: H3Event, key: string, fileName: string, seconds = 60) {
  const safe = fileName.replace(/["\\\r\n]/g, '_')
  return getSignedUrl(r2(event), new GetObjectCommand({
    Bucket: bucket(event), Key: key,
    ResponseContentDisposition: `attachment; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
  }), { expiresIn: seconds })
}

/** Tamanho do objeto gravado, ou null se ele não existe. */
export async function objectSize(event: H3Event, key: string): Promise<number | null> {
  try {
    const head = await r2(event).send(new HeadObjectCommand({ Bucket: bucket(event), Key: key }))
    return head.ContentLength ?? null
  }
  catch { return null }
}

/** Primeiros bytes do objeto, para conferir a assinatura do arquivo. */
export async function readObjectStart(event: H3Event, key: string, bytes: number): Promise<Buffer> {
  const res = await r2(event).send(new GetObjectCommand({ Bucket: bucket(event), Key: key, Range: `bytes=0-${bytes - 1}` }))
  return Buffer.from(await res.Body!.transformToByteArray())
}

export async function removeObject(event: H3Event, key: string) {
  await r2(event).send(new DeleteObjectCommand({ Bucket: bucket(event), Key: key })).catch(() => {})
}
