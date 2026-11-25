import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'

test('la prueba de sincronización se abre desde la muestra y explica su estado', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Abrir prueba de sincronización' }).click()
  await expect(page.getByRole('heading', { name: 'Sincronización manual' })).toBeVisible()
  await expect(page.getByText('Prueba sintética de operaciones y archivos entre dispositivos.')).toBeVisible()
})

test('envía por acción manual, reintenta el adjunto y recibe sin reemplazar el almacenamiento local', async ({ browser }) => {
  const email = `sync-${randomUUID()}@example.test`
  const password = 'Prueba-local-123!'
  const first = await browser.newContext()
  const firstPage = await first.newPage()
  await firstPage.goto('/viabilidad/sync')
  await firstPage.getByLabel('Correo').fill(email)
  await firstPage.getByLabel('Contraseña').fill(password)
  await firstPage.getByRole('button', { name: 'Crear cuenta de prueba' }).click()
  await expect(firstPage.getByRole('heading', { name: 'Preparar el negocio sintético' })).toBeVisible()
  await firstPage.getByRole('button', { name: 'Crear y autorizar este dispositivo' }).click()
  await expect(firstPage.getByRole('heading', { name: 'Operaciones sintéticas' })).toBeVisible()

  await first.setOffline(true)
  await firstPage.getByLabel('Etiqueta de operación').fill('Adjunto de prueba')
  await firstPage.getByLabel('Archivo privado opcional').setInputFiles({
    name: 'comprobante.txt', mimeType: 'text/plain', buffer: Buffer.from('contenido de prueba'),
  })
  await firstPage.getByRole('button', { name: 'Guardar en este dispositivo' }).click()
  await expect(firstPage.getByText('Operación guardada en este dispositivo. Sigue pendiente hasta que elijas sincronizar.')).toBeVisible()
  await expect(firstPage.getByText('Pendiente', { exact: true })).toBeVisible()

  await first.setOffline(false)
  await expect(firstPage.getByText('Pendiente', { exact: true })).toBeVisible()
  await firstPage.getByRole('button', { name: /Sincronizar ahora/ }).click()
  await expect(firstPage.getByText('Sincronización completada.', { exact: false })).toBeVisible()
  await expect(firstPage.getByText('Enviado', { exact: true })).toBeVisible()

  const second = await browser.newContext()
  const secondPage = await second.newPage()
  await secondPage.goto('/viabilidad/sync')
  await secondPage.getByLabel('Correo').fill(email)
  await secondPage.getByLabel('Contraseña').fill(password)
  await secondPage.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(secondPage.getByRole('heading', { name: 'Operaciones sintéticas' })).toBeVisible()
  await expect(secondPage.getByText('Adjunto de prueba')).toHaveCount(0)
  await second.setOffline(true)
  await secondPage.getByLabel('Etiqueta de operación').fill('Pendiente del segundo dispositivo')
  await secondPage.getByRole('button', { name: 'Guardar en este dispositivo' }).click()
  await expect(secondPage.getByText('Pendiente del segundo dispositivo')).toBeVisible()
  await second.setOffline(false)
  await secondPage.getByRole('button', { name: /Sincronizar ahora/ }).click()
  await expect(secondPage.getByText('Adjunto de prueba')).toBeVisible()
  await expect(secondPage.getByText('Pendiente del segundo dispositivo')).toBeVisible()
  await expect(secondPage.getByText('Enviado', { exact: true })).toHaveCount(2)
  await first.close()
  await second.close()
})
