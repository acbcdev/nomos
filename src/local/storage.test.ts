import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { createLocalStore } from './storage'

test('recupera el registro y su operación pendiente al reabrir el almacenamiento', async () => {
  const name = `local-${crypto.randomUUID()}`
  const store = createLocalStore(name)
  const record = { id: 'registro-1', operationId: 'operacion-1', label: 'Prueba offline' }
  await store.save(record)
  store.close()

  const reopened = createLocalStore(name)
  expect(await reopened.read()).toEqual({
    records: [record],
    pending: [record],
  })
  reopened.close()
})

test('revierte el registro cuando falla el pendiente y permite guardar después', async () => {
  const name = `local-${crypto.randomUUID()}`
  const store = createLocalStore(name)
  const original = { id: 'registro-1', operationId: 'operacion-1', label: 'Conservado' }
  await store.save(original)
  await expect(store.save({ id: 'registro-2', operationId: 'operacion-1', label: 'No guardado' }))
    .rejects.toMatchObject({ name: 'ConstraintError' })
  store.close()

  const reopened = createLocalStore(name)
  expect(await reopened.read()).toEqual({ records: [original], pending: [original] })
  const recovered = { id: 'registro-3', operationId: 'operacion-3', label: 'Recuperado' }
  await reopened.save(recovered)
  expect(await reopened.read()).toEqual({ records: [original, recovered], pending: [original, recovered] })
  reopened.close()
})
