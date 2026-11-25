import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import type { Database } from '../src/backend/database.types.ts'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createClient } from '@supabase/supabase-js'

const url = process.env.NOMOS_TEST_URL!
const key = process.env.NOMOS_TEST_PUBLIC_KEY!
const client = () => createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

test('an authenticated person creates and reads a synthetic operation for their business', async (t) => {
  const person = client()
  const email = `nomos-${randomUUID()}@example.test`
  const password = `Local-${randomUUID()}!`
  const signup = await person.auth.signUp({ email, password })
  assert.equal(signup.error, null)
  await person.auth.signOut()
  const login = await person.auth.signInWithPassword({ email, password })
  assert.equal(login.error, null)
  const business = await person.rpc('create_test_business', { p_name: 'Negocio sintético A' })
  assert.equal(business.error?.code ?? null, null, 'server creates a business for its authenticated member')
  const businessId = business.data
  assert.ok(businessId)
  const id = randomUUID()
  const saved = await person.rpc('create_test_operation', {
    p_operation_id: id, p_business_id: businessId, p_body: { label: 'Operación sintética A' },
  })
  assert.equal(saved.error?.code ?? null, null)
  const retried = await person.rpc('create_test_operation', {
    p_operation_id: id, p_business_id: businessId, p_body: { label: 'Operación sintética A' },
  })
  assert.equal(retried.error, null, 'retry returns the already committed operation')
  assert.equal(retried.data?.operation_id, id)
  assert.equal((await person.rpc('create_test_operation', {
    p_operation_id: id, p_business_id: businessId, p_body: { label: 'Payload distinto' },
  })).error?.code, '23505', 'reusing an operation ID with different contents is rejected')
  const read = await person.from('test_operations').select('operation_id,body').eq('operation_id', id).single()
  assert.equal(read.error?.code ?? null, null)
  assert.deepEqual(read.data, { operation_id: id, body: { label: 'Operación sintética A' } })
  await t.test('a member uploads and reads exact bytes from private Storage', async () => {
    const path = `${businessId}/${randomUUID()}.txt`
    const bucket = person.storage.from('business-files')
    const uploaded = await bucket.upload(path, new Blob(['Comprobante sintético A'], { type: 'text/plain' }))
    assert.equal(uploaded.error?.message ?? null, null)
    const downloaded = await bucket.download(path)
    assert.equal(downloaded.error?.message ?? null, null)
    assert.equal(await downloaded.data!.text(), 'Comprobante sintético A')
  })
  await t.test('a retried file upload keeps one private path and one linked operation', async () => {
    const operationId = randomUUID()
    const path = `${businessId}/${operationId}`
    const bucket = person.storage.from('business-files')
    assert.equal((await bucket.upload(path, new Blob(['Adjunto sin conexión']))).error, null)
    assert.equal((await bucket.upload(path, new Blob(['Adjunto sin conexión']), { upsert: true })).error, null)
    const attached = await person.rpc('create_test_operation', {
      p_operation_id: operationId, p_business_id: businessId,
      p_body: { label: 'Operación con archivo', attachmentPath: path },
    })
    assert.equal(attached.error, null)
    const retry = await person.rpc('create_test_operation', {
      p_operation_id: operationId, p_business_id: businessId,
      p_body: { label: 'Operación con archivo', attachmentPath: path },
    })
    assert.equal(retry.error, null)
    assert.deepEqual(retry.data?.body, { label: 'Operación con archivo', attachmentPath: path })
    assert.equal(await (await bucket.download(path)).data!.text(), 'Adjunto sin conexión')
  })
  await t.test('two businesses deny exact-ID record, action and file attacks', async () => {
    const other = client()
    const signupB = await other.auth.signUp({
      email: `nomos-${randomUUID()}@example.test`, password: `Local-${randomUUID()}!`,
    })
    assert.equal(signupB.error, null)
    const businessB = await other.rpc('create_test_business', { p_name: 'Negocio sintético B' })
    assert.equal(businessB.error, null)
    const otherBusinessId = businessB.data
    assert.ok(otherBusinessId)
    const otherId = randomUUID()
    const positive = await other.rpc('create_test_operation', {
      p_operation_id: otherId, p_business_id: otherBusinessId, p_body: { label: 'Operación sintética B' },
    })
    assert.equal(positive.error, null)
    const path = `${otherBusinessId}/${randomUUID()}.txt`
    const uploaded = await other.storage.from('business-files').upload(path, new Blob(['Archivo privado B']))
    assert.equal(uploaded.error, null)

    const recordAttack = await person.from('test_operations').select('*').eq('operation_id', otherId)
    assert.equal(recordAttack.error, null)
    assert.deepEqual(recordAttack.data, [])
    const businessAttack = await person.from('test_businesses').select('*').eq('id', otherBusinessId)
    assert.equal(businessAttack.error, null)
    assert.deepEqual(businessAttack.data, [])
    const actionAttack = await person.rpc('create_test_operation', {
      p_operation_id: randomUUID(), p_business_id: otherBusinessId, p_body: { label: 'Intrusión' },
    })
    assert.equal(actionAttack.error?.code, '42501')
    const insertAttack = await person.from('test_operations').insert({
      operation_id: randomUUID(), business_id: otherBusinessId, body: { label: 'Intrusión directa' },
    })
    assert.equal(insertAttack.error?.code, '42501')
    const updateAttack = await person.from('test_operations').update({ body: { label: 'Alterado' } }).eq('operation_id', otherId)
    assert.equal(updateAttack.error?.code, '42501')
    const deleteAttack = await person.from('test_operations').delete().eq('operation_id', otherId)
    assert.equal(deleteAttack.error?.code, '42501')
    const escalation = await person.from('business_members').insert({
      business_id: otherBusinessId, user_id: login.data.user!.id, can_write: true,
    })
    assert.equal(escalation.error?.code, '42501')

    assert.ok((await person.storage.from('business-files').download(path)).error)
    assert.ok((await person.storage.from('business-files').upload(`${otherBusinessId}/${randomUUID()}.txt`, new Blob(['Intrusión']))).error)
    assert.ok((await person.storage.from('business-files').upload(path, new Blob(['Alterado']), { upsert: true })).error)
    const listing = await person.storage.from('business-files').list(otherBusinessId)
    assert.equal(listing.error, null)
    assert.deepEqual(listing.data, [])
    const publicUrl = other.storage.from('business-files').getPublicUrl(path).data.publicUrl
    const publicRead = await fetch(publicUrl)
    assert.equal(publicRead.ok, false)

    const unchanged = await other.from('test_operations').select('body').eq('operation_id', otherId).single()
    assert.equal(unchanged.error, null)
    assert.deepEqual(unchanged.data?.body, { label: 'Operación sintética B' })
    const ownRecords = await other.from('test_operations').select('operation_id')
    assert.equal(ownRecords.error, null)
    assert.deepEqual(ownRecords.data, [{ operation_id: otherId }])
    const unchangedFile = await other.storage.from('business-files').download(path)
    assert.equal(unchangedFile.error, null)
    assert.equal(await unchangedFile.data!.text(), 'Archivo privado B')
  })

  await t.test('no session can read, write, execute actions or fetch private bytes', async () => {
    const anonymous = client()
    assert.equal((await anonymous.from('test_operations').select('*').eq('operation_id', id)).error?.code, '42501')
    assert.equal((await anonymous.rpc('create_test_business', { p_name: 'Sin sesión' })).error?.code, '42501')
    assert.equal((await anonymous.rpc('create_test_operation', {
      p_operation_id: randomUUID(), p_business_id: businessId, p_body: { label: 'Sin sesión' },
    })).error?.code, '42501')
    assert.ok((await anonymous.storage.from('business-files').upload(`${businessId}/anonymous.txt`, new Blob(['Sin sesión']))).error)
    // This path exists: failure cannot be mistaken for a missing file.
    const path = `${businessId}/${randomUUID()}.txt`
    assert.equal((await person.storage.from('business-files').upload(path, new Blob(['Privado A']))).error, null)
    assert.ok((await anonymous.storage.from('business-files').download(path)).error)
    const wrongLogin = await anonymous.auth.signInWithPassword({ email, password: 'Invalid-password!' })
    assert.equal(wrongLogin.error?.code, 'invalid_credentials')
  })

  await t.test('a read-only member reads own business but cannot write or grant permission', async () => {
    const reader = client()
    const signupReader = await reader.auth.signUp({
      email: `nomos-${randomUUID()}@example.test`, password: `Local-${randomUUID()}!`,
    })
    assert.equal(signupReader.error, null)
    const readerId = signupReader.data.user!.id
    // Administrative LOCAL fixture setup only. Every assertion uses the public authenticated API.
    execFileSync('docker', ['exec', '-i', 'supabase_db_nomos-mvp', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], {
      input: `insert into public.business_members(business_id,user_id,can_write) values ('${businessId}','${readerId}',false);`,
      encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
    })
    const readable = await reader.from('test_operations').select('body').eq('operation_id', id).single()
    assert.equal(readable.error, null)
    assert.deepEqual(readable.data?.body, { label: 'Operación sintética A' })
    assert.equal((await reader.rpc('create_test_operation', {
      p_operation_id: randomUUID(), p_business_id: businessId, p_body: { label: 'Sin permiso' },
    })).error?.code, '42501')
    assert.equal((await reader.from('business_members').update({ can_write: true }).eq('user_id', readerId)).error?.code, '42501')
    const path = `${businessId}/${randomUUID()}.txt`
    assert.equal((await person.storage.from('business-files').upload(path, new Blob(['Lectura autorizada']))).error, null)
    const download = await reader.storage.from('business-files').download(path)
    assert.equal(download.error, null)
    assert.equal(await download.data!.text(), 'Lectura autorizada')
    assert.ok((await reader.storage.from('business-files').upload(`${businessId}/${randomUUID()}.txt`, new Blob(['Sin permiso']))).error)
  })

  await t.test('the shared Zod client saves the minimal contract and rejects malformed input', async () => {
    const { testOperationSchema, saveTestOperation } = await import('../src/backend/client.ts')
    const operation = { operationId: randomUUID(), businessId, body: { label: 'Contrato validado' } }
    assert.deepEqual(await saveTestOperation(person, operation), operation)
    for (const body of [{}, { label: '' }, { label: 123 }, { label: 'x', extra: true }, { label: 'x'.repeat(201) }]) {
      assert.equal(testOperationSchema.safeParse({ ...operation, body }).success, false)
    }
    assert.equal(testOperationSchema.safeParse({ ...operation, businessId: 'otro-negocio' }).success, false)
    await assert.rejects(() => saveTestOperation(person, { ...operation, body: { label: '' } }))
    const emoji = { ...operation, operationId: randomUUID(), body: { label: '🌱'.repeat(200) } }
    assert.deepEqual(await saveTestOperation(person, emoji), emoji)
  })

  await t.test('direct HTTP and RPC reject invalid payloads even when Zod is bypassed', async () => {
    const session = await person.auth.getSession()
    const headers = {
      apikey: key, Authorization: `Bearer ${session.data.session!.access_token}`,
      'Content-Type': 'application/json',
    }
    const invalidBodies = [null, {}, [], 'texto', { label: '' }, { label: 123 }, { label: null }, { label: 'x', extra: true }, { label: 'x'.repeat(201) }]
    for (const body of invalidBodies) {
      for (const rpc of [false, true]) {
        const operationId = randomUUID()
        const payload: Record<string, unknown> = rpc
          ? { p_operation_id: operationId, p_business_id: businessId, p_body: body }
          : { operation_id: operationId, business_id: businessId, body }
        const response: Response = await fetch(`${url}/rest/v1/${rpc ? 'rpc/create_test_operation' : 'test_operations'}`, {
          method: 'POST', headers, body: JSON.stringify(payload),
        })
        assert.equal(response.status, 400)
        const failure = await response.json()
        assert.ok(failure && typeof failure === 'object' && 'code' in failure)
        assert.equal(failure.code, body === null ? '23502' : '23514')
        const absent = await person.from('test_operations').select('operation_id').eq('operation_id', operationId).maybeSingle()
        assert.equal(absent.error, null)
        assert.equal(absent.data, null)
      }
    }
    const spoofed = await person.from('test_operations').insert({
      operation_id: randomUUID(), business_id: businessId, body: { label: 'Autor elegido por cliente' },
      author_id: login.data.user!.id,
    })
    assert.equal(spoofed.error?.code, '42501')
    const attributed = await person.from('test_operations').select('author_id').eq('operation_id', id).single()
    assert.equal(attributed.error, null)
    assert.equal(attributed.data?.author_id, login.data.user!.id)
  })

})
