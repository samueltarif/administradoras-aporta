import { S3Client, ListObjectsV2Command, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import dotenv from 'dotenv'

dotenv.config()

const accountId = process.env.NUXT_R2_ACCOUNT_ID
const accessKeyId = process.env.NUXT_R2_ACCESS_KEY_ID
const secretAccessKey = process.env.NUXT_R2_SECRET_ACCESS_KEY
const bucket = process.env.NUXT_R2_BUCKET

console.log('=== TESTE DE CONEXÃO CLOUDFLARE R2 ===')
console.log(`Account ID: ${accountId ? accountId.slice(0, 6) + '...' + accountId.slice(-4) : 'NÃO DEFINIDO'}`)
console.log(`Access Key ID: ${accessKeyId ? accessKeyId.slice(0, 6) + '...' + accessKeyId.slice(-4) : 'NÃO DEFINIDO'}`)
console.log(`Bucket: ${bucket || 'NÃO DEFINIDO'}`)
console.log(`Endpoint: https://${accountId}.r2.cloudflarestorage.com`)

if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
  console.error('ERRO: Variáveis NUXT_R2_* incompletas no .env')
  process.exit(1)
}

const s3 = new S3Client({
  region: 'auto',
  forcePathStyle: true,
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId,
    secretAccessKey,
  },
})

async function runTests() {
  const testKey = `_e2e_test_${Date.now()}.txt`
  const testContent = `Teste de conectividade R2 - ${new Date().toISOString()}`

  try {
    // 1. Listar objetos no bucket
    console.log('\n[1/5] Testando Listagem de Objetos (ListObjectsV2)...')
    const listRes = await s3.send(new ListObjectsV2Command({ Bucket: bucket, MaxKeys: 5 }))
    console.log(`✓ Conectado ao bucket "${bucket}". Objetos encontrados: ${listRes.KeyCount ?? 0}`)

    // 2. Gravação de objeto de teste
    console.log(`\n[2/5] Testando Upload de Objeto (${testKey})...`)
    await s3.send(new PutObjectCommand({
      Bucket: bucket,
      Key: testKey,
      Body: Buffer.from(testContent, 'utf-8'),
      ContentType: 'text/plain',
    }))
    console.log(`✓ Objeto gravado com sucesso no R2!`)

    // 3. Leitura e integridade
    console.log(`\n[3/5] Testando Download e Integridade do Objeto...`)
    const headRes = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: testKey }))
    console.log(`✓ Metadados conferidos (ContentLength: ${headRes.ContentLength} bytes, ContentType: ${headRes.ContentType})`)

    const getRes = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: testKey }))
    const bodyText = await getRes.Body.transformToString('utf-8')
    if (bodyText === testContent) {
      console.log(`✓ Conteúdo validado com 100% de integridade: "${bodyText}"`)
    } else {
      throw new Error(`Inconsistência de conteúdo: esperado "${testContent}", recebido "${bodyText}"`)
    }

    // 4. Teste de URL Pré-assinada (Presigned URL)
    console.log(`\n[4/5] Testando Geração de Presigned URL...`)
    const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({
      Bucket: bucket,
      Key: `_presigned_${testKey}`,
      ContentType: 'text/plain',
    }), { expiresIn: 300 })
    console.log(`✓ Presigned Upload URL gerada com sucesso (${uploadUrl.split('?')[0]})`)

    const downloadUrl = await getSignedUrl(s3, new GetObjectCommand({
      Bucket: bucket,
      Key: testKey,
    }), { expiresIn: 60 })
    console.log(`✓ Presigned Download URL gerada com sucesso (${downloadUrl.split('?')[0]})`)

    // 5. Limpeza do objeto de teste
    console.log(`\n[5/5] Limpando objeto de teste (${testKey})...`)
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: testKey }))
    console.log(`✓ Objeto de teste removido com sucesso. Bucket limpo!`)

    console.log('\n=============================================')
    console.log('>>> TODOS OS TESTES DO CLOUDFLARE R2 PASSARAM! <<<')
    console.log('=============================================')
  } catch (err) {
    console.error('\n❌ FALHA NO TESTE DO R2:')
    console.error(err)
    process.exit(1)
  }
}

runTests()
