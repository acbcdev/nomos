import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'

test('configura módulos, identidad y un producto con precio consultable', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'La configuración conectada al backend se verifica una vez.')
  await page.goto('/configuracion')
  await page.getByLabel('Correo').fill(`nomos-setup-${randomUUID()}@example.test`)
  await page.getByLabel('Contraseña').fill(`Local-${randomUUID()}!`)
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  await expect(page.getByRole('heading', { name: 'Crea el negocio' })).toBeVisible()

  await page.getByLabel('Nombre del negocio').fill('Café Horizonte')
  await page.getByRole('button', { name: 'Crear negocio' }).click()
  await expect(page.getByRole('heading', { name: 'Identidad y operación' })).toBeVisible()

  await page.getByLabel('Nombre', { exact: true }).fill('Café Horizonte Centro')
  await page.getByLabel('Moneda de operación').selectOption('USD')
  await page.getByLabel('Formato regional').selectOption('en-US')
  await page.getByRole('button', { name: 'Lavanda', exact: true }).click()
  await page.getByRole('checkbox').nth(1).check()
  await page.getByRole('checkbox').nth(3).check()
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Configuración del negocio guardada.')).toBeVisible()
  const expenses = page.getByRole('checkbox').nth(3)
  await expenses.uncheck()
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByRole('alert')).toContainText('No se puede desactivar un módulo hasta verificar pendientes')
  await expenses.check()

  await page.getByLabel('Producto').fill('Pan de masa madre')
  await page.getByLabel('Precio de venta (USD)').fill('12.50')
  await page.getByLabel('Cómo se vende').selectOption('amount')
  await page.getByRole('button', { name: 'Guardar producto' }).click()
  await expect(page.getByText('Pan de masa madre')).toBeVisible()
  await expect(page.getByText('$12.50')).toBeVisible()
  await expect(page.getByText('Venta por importe')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Personas y permisos' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('configuracion-catalogo.png'), fullPage: true })
})
