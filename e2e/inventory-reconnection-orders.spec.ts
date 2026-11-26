import { expect,test,type BrowserContext,type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

test('inventory entries from two offline devices reconcile in either reconnect order',async({browser})=>{
  test.setTimeout(60_000)
  const email=`nomos-inventory-reconnect-${randomUUID()}@example.test`,password=`Local-${randomUUID()}!`
  const first=await browser.newContext()
  let second:BrowserContext|null=null
  const firstPage=await first.newPage()
  let secondPage:Page
  const prepareDevice=async(page:Page,name:string,createAccount=false)=>{
    if(createAccount){
      await page.goto('/configuracion')
      await page.getByLabel('Correo').fill(email);await page.getByLabel('Contraseña').fill(password);await page.getByRole('button',{name:'Crear cuenta'}).click()
      await page.getByLabel('Nombre del negocio').fill('Reconexión de inventario');await page.getByRole('button',{name:'Crear negocio'}).click()
      await page.getByLabel('Nombre',{exact:true}).fill('Reconexión de inventario');await page.getByLabel('Moneda de operación').selectOption('USD');await page.getByLabel('Formato regional').selectOption('en-US')
      await page.getByRole('checkbox',{name:/^Pedidos/}).uncheck();await page.getByRole('checkbox',{name:/^Inventario/}).check();await page.getByRole('button',{name:'Guardar cambios'}).click();await expect(page.getByText(/Configuración del negocio guardada/)).toBeVisible()
      await page.goto('/inventario');await page.getByLabel('Nombre del ingrediente').fill('Harina');await page.getByRole('button',{name:'Añadir a Inventario'}).click();await expect(page.getByText('Harina',{exact:true})).toBeVisible()
      await page.goto('/turno')
    }else await page.goto('/turno')
    await expect(page.getByLabel('Nombre de este celular')).toBeVisible()
    await page.getByLabel('Nombre de este celular').fill(name);await page.getByRole('button',{name:'Preparar turno en este celular'}).click();await page.getByLabel(`PIN local de ${email}`).fill('042681');await page.getByRole('button',{name:'Guardar PIN'}).click();await expect(page.getByText('PIN guardado solo en este celular. Se almacenó un verificador, no el PIN.')).toBeVisible();await page.getByLabel('Entrar con PIN en este celular').fill('042681');await page.getByRole('button',{name:'Iniciar sesión local'}).click();await expect(page.getByText(`Sesión local: ${email}`)).toBeVisible()
    await page.goto('/viabilidad/sync');await page.getByRole('button',{name:/Sincronizar ahora/}).click();await expect(page.getByText(/Sincronización completada/)).toBeVisible()
  }
  const addOfflineEntry=async(page:Page,context:BrowserContext,quantity:string)=>{
    await page.goto('/inventario');await expect(page.getByText(/Ingrediente · \d+ g/)).toBeVisible();await context.setOffline(true);await expect(page.getByText(/Sin conexión/)).toBeVisible();await page.getByLabel('Artículo').selectOption({index:1});await page.getByLabel('Tipo de entrada').selectOption('manual_entry');await page.getByLabel('Cantidad recibida').fill(quantity);await page.getByLabel('Unidad',{exact:true}).selectOption('g');await page.getByRole('button',{name:'Guardar entrada'}).click();await expect(page.getByText('Entrada guardada en este celular. Pendiente de sincronizar.')).toBeVisible()
  }
  const reconnect=async(page:Page,context:BrowserContext)=>{
    await context.setOffline(false);await page.reload();await page.getByRole('button',{name:'Sincronizar ahora'}).click();await expect(page.getByText(/Sincronización manual terminada\./)).toBeVisible()
  }
  try{
    await prepareDevice(firstPage,'Simulador A',true)
    const firstDeviceId=await firstPage.evaluate(()=>localStorage.getItem('nomos-sync-device-id'))
    await firstPage.goto('/inventario');await firstPage.getByLabel('Artículo').selectOption({label:'Harina · saldo 0 g'});await firstPage.getByLabel('Tipo de entrada').selectOption('manual_entry');await firstPage.getByLabel('Cantidad recibida').fill('100');await firstPage.getByLabel('Unidad',{exact:true}).selectOption('g');await firstPage.getByRole('button',{name:'Guardar entrada'}).click();await expect(firstPage.getByText('Ingrediente · 100 g')).toBeVisible()
    second=await browser.newContext({storageState:await first.storageState()});await second.addInitScript((id)=>localStorage.setItem('nomos-sync-device-id',id),randomUUID());secondPage=await second.newPage()
    await prepareDevice(secondPage,'Simulador B')
    await expect.poll(()=>secondPage.evaluate(()=>localStorage.getItem('nomos-sync-device-id'))).not.toBe(firstDeviceId)
    await firstPage.goto('/inventario');await secondPage.goto('/inventario')
    await addOfflineEntry(firstPage,first,'50');await addOfflineEntry(secondPage,second,'50')
    await reconnect(firstPage,first);await expect(firstPage.getByText('Ingrediente · 150 g')).toBeVisible()
    await reconnect(secondPage,second);await expect(secondPage.getByText('Ingrediente · 200 g')).toBeVisible()
    await firstPage.goto('/inventario');await secondPage.goto('/inventario')
    await addOfflineEntry(firstPage,first,'25');await addOfflineEntry(secondPage,second,'25')
    await reconnect(secondPage,second);await expect(secondPage.getByText('Ingrediente · 225 g')).toBeVisible()
    await reconnect(firstPage,first);await expect(firstPage.getByText('Ingrediente · 250 g')).toBeVisible()
    await firstPage.screenshot({path:'.scratch/mvp-implementacion/evidence/24/reconexion-inventario-ambos-ordenes.png',fullPage:true})
  }finally{await first.close();if(second)await second.close()}
})
