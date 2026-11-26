import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import type { Database, Json } from '../src/backend/database.types.ts'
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
  const owner = await person.from('business_members').select('permissions').eq('business_id',businessId).single()
  assert.ok(owner.data)
  assert.equal((owner.data.permissions as Record<string,boolean>)['devices.authorize'],true)
  await t.test('business setup preserves module dependencies, exact catalog prices and explicit permissions', async () => {
    const setup = await person.rpc('update_business_setup', {
      p_business_id: businessId, p_name: 'Negocio con reglas', p_accent: 'lavanda', p_currency: 'USD',
      p_locale: 'es-CO', p_time_zone: 'America/Bogota', p_day_start: '04:00:00',
      p_enabled_modules: ['pedidos', 'mesas', 'gastos'],
    })
    assert.equal(setup.error, null)
    assert.equal((await person.rpc('update_business_cash_entry_mode',{p_business_id:businessId,p_mode:'exact'})).error,null)
    const row = await person.from('test_businesses').select('accent,currency,locale,time_zone,operational_day_start,enabled_modules,cash_entry_mode').eq('id', businessId).single()
    assert.deepEqual(row.data, { accent: 'lavanda', currency: 'USD', locale: 'es-CO', time_zone: 'America/Bogota', operational_day_start: '04:00:00', enabled_modules: ['pedidos', 'mesas', 'gastos'], cash_entry_mode:'exact' })
    assert.equal((await person.rpc('update_business_setup', {
      p_business_id: businessId, p_name: 'Negocio con reglas', p_accent: 'lavanda', p_currency: 'USD',
      p_locale: 'es-CO', p_time_zone: 'America/Bogota', p_day_start: '04:00:00', p_enabled_modules: ['pedidos','mesas'],
    })).error, null, 'module deactivation is safe before any device is prepared')
    assert.ok((await person.rpc('update_business_setup', {
      p_business_id: businessId, p_name: 'Inválido', p_accent: 'menta', p_currency: 'USD', p_locale: 'es-CO',
      p_time_zone: 'America/Bogota', p_day_start: '00:00:00', p_enabled_modules: ['mesas'],
    })).error, 'Mesas cannot be enabled without Pedidos')

    const product = await person.rpc('save_business_product', {
      p_business_id: businessId, p_product_id: null, p_name: 'Precio preciso', p_price_minor_units: '9007199254740993',
      p_sale_mode: 'amount', p_active: true,
    })
    assert.equal(product.error, null)
    const savedProduct = await person.from('business_products').select('price_minor_units,sale_mode').eq('id', product.data!).single()
    assert.equal(String(savedProduct.data?.price_minor_units), '9007199254740993')
    assert.equal(savedProduct.data?.sale_mode, 'amount')

    const deviceId = randomUUID()
    const turnEnd = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString()
    const authorization = await person.rpc('prepare_business_device', {
      p_business_id: businessId, p_device_id: deviceId, p_name: 'Mostrador Android',
      p_user_ids: [login.data.user!.id], p_turn_ends_at: turnEnd,
    })
    const secondDeviceId=randomUUID()
    const secondDeviceAuthorization=await person.rpc('prepare_business_device',{p_business_id:businessId,p_device_id:secondDeviceId,p_name:'Segundo mostrador',p_user_ids:[login.data.user!.id],p_turn_ends_at:turnEnd})
    assert.equal(authorization.error, null)
    assert.equal(secondDeviceAuthorization.error,null)
    const pendingConfigDevices=await person.rpc('list_business_device_sync_status',{p_business_id:businessId})
    assert.deepEqual(pendingConfigDevices.data?.map((row)=>row.name).sort(),['Mostrador Android','Segundo mostrador'])
    const sensitiveUpdate=await person.rpc('update_business_configuration',{
      p_business_id:businessId,p_name:'Negocio con reglas',p_accent:'lavanda',p_currency:'USD',p_locale:'es-CO',p_time_zone:'America/Guayaquil',p_day_start:'04:00:00',
      p_enabled_modules:['pedidos','mesas','gastos'],p_margin_hours:12,p_hard_limit_hours:72,p_cash_mode:'exact',p_counter_timing:'after_service',p_takeout_timing:'after_service',p_refund_mode:'disabled',
    })
    assert.equal(sensitiveUpdate.error?.code,'55000',sensitiveUpdate.error?.message??'sensitive configuration waits for every prepared phone to sync')
    assert.equal((await person.rpc('update_offline_authorization_limits',{p_business_id:businessId,p_margin_hours:14,p_hard_limit_hours:72})).error?.code,'55000','offline authorization limits reuse the same device-sync barrier')
    assert.equal((await person.rpc('update_business_payment_timing',{p_business_id:businessId,p_service_mode:'counter',p_timing:'before_service'})).error?.code,'55000','legacy payment-timing updates lock and check the same barrier')
    assert.equal((await person.rpc('update_business_cash_entry_mode',{p_business_id:businessId,p_mode:'received'})).error?.code,'55000')
    assert.equal((await person.rpc('update_business_refund_mode',{p_business_id:businessId,p_mode:'total_only'})).error?.code,'55000')
    assert.equal((await person.rpc('update_business_sales_rules',{p_business_id:businessId,p_cash_mode:'received',p_counter_timing:'before_service',p_takeout_timing:'after_service',p_refund_mode:'total_only'})).error?.code,'55000')
    assert.ok(authorization.data)
    assert.deepEqual(authorization.data.authorized_user_ids, [login.data.user!.id])
    assert.equal(authorization.data.status, 'authorized')
    assert.equal((authorization.data.authorization_snapshot as {business:{currency:string}}).business.currency, 'USD')
    assert.equal((authorization.data.authorization_snapshot as {resources:{scope:string}}).resources.scope, 'business')
    assert.ok(Date.parse(authorization.data.expires_at) > Date.parse(turnEnd), 'the 12-hour margin extends the shift')
    const cash = await person.rpc('open_business_cash',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_opening_amount:'5000',p_participating_device_ids:[deviceId,secondDeviceId],
    })
    assert.equal(cash.error,null)
    assert.equal((await person.rpc('get_open_business_cash',{p_business_id:businessId})).data?.[0].id,cash.data?.id)
    assert.equal((await person.rpc('list_cash_participant_devices',{p_business_id:businessId})).data?.[0].device_id,deviceId)
    const accountOperationId=randomUUID()
    const account=await person.rpc('create_business_account',{
      p_operation_id:accountOperationId,p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_name:'Mostrador',p_service_mode:'counter',
    })
    assert.equal(account.error,null)
    const saleOperationId=randomUUID()
    const saleItem=await person.rpc('add_business_account_item',{
      p_operation_id:saleOperationId,p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_account_id:account.data!.id,p_product_id:product.data!,p_quantity:null,p_amount:'2000',p_delivered:false,
    })
    assert.equal(saleItem.error,null,'amount-based bread is sold without a physical quantity')
    assert.equal(saleItem.data?.line_total_minor_units,'2000')
    const delivery=await person.rpc('mark_business_item_delivered',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_item_id:saleItem.data!.id,
    })
    assert.equal(delivery.error,null,'a pending product can be marked delivered later')
    assert.equal(delivery.data?.service_status,'delivered')
    const accountSnapshot=await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:deviceId})
    const openAccounts=(accountSnapshot.data as {snapshot:{openAccounts:{id:string;items:{product_name:string}[]}[]}}).snapshot.openAccounts
    assert.equal(openAccounts.find((item)=>item.id===account.data!.id)?.items[0]?.product_name,'Precio preciso','prepared devices receive open accounts with their line items')
    assert.equal((accountSnapshot.data as {snapshot:{openCash:{id:string}}}).snapshot.openCash.id,cash.data!.id,'prepared devices receive the open cash register')
    assert.ok((await person.rpc('pay_business_account',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_account_id:account.data!.id,p_received:'5000',
    })).error,'exact mode rejects extra cash rather than bypassing its business setting')
    const insufficient=await person.rpc('pay_business_account',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_account_id:account.data!.id,p_received:'1999',
    })
    assert.ok(insufficient.error,'insufficient cash cannot confirm a payment')
    const paymentOperationId=randomUUID()
    const paymentRecordedAt=new Date().toISOString()
    const payment=await person.rpc('pay_business_account',{
      p_operation_id:paymentOperationId,p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_account_id:account.data!.id,p_received:'2000',p_recorded_at:paymentRecordedAt,
    })
    assert.equal(payment.error,null)
    assert.deepEqual({total:payment.data?.total_minor_units,received:payment.data?.received_minor_units,change:payment.data?.change_minor_units},{total:'2000',received:'2000',change:'0'})
    assert.equal((await person.rpc('pay_business_account',{
      p_operation_id:paymentOperationId,p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_account_id:account.data!.id,p_received:'2000',p_recorded_at:paymentRecordedAt,
    })).error,null,'retry does not create a second payment')
    const receipt=await person.rpc('get_business_receipt',{p_account_id:account.data!.id})
    assert.equal(receipt.error,null)
    assert.equal((receipt.data as {payment:{change_minor_units:string}}).payment.change_minor_units,'0')
    assert.ok((receipt.data as {paidAt:string}).paidAt,'reissued receipts retain the original payment time')
    assert.ok((await person.from('test_businesses').select('first_amount_at').eq('id',businessId).single()).data?.first_amount_at)
    const linkedAccount=await person.rpc('create_business_account',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_name:'Mostrador · continuación',p_service_mode:'counter',p_linked_from:account.data!.id,
    })
    assert.equal(linkedAccount.error,null,'new consumption gets a linked account after payment')
    assert.equal((receipt.data as {account:{status:string}}).account.status,'paid')
    const latestSnapshot=await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:deviceId})
    const latest=latestSnapshot.data as {revision:number;snapshot:Json}
    assert.equal((await person.rpc('acknowledge_business_device_sync',{
      p_business_id:businessId,p_device_id:deviceId,p_revision:latest.revision,p_snapshot:latest.snapshot,
    })).error,null)
    const secondLatestSnapshot=await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:secondDeviceId})
    const secondLatest=secondLatestSnapshot.data as {revision:number;snapshot:Json}
    assert.equal((await person.rpc('acknowledge_business_device_sync',{p_business_id:businessId,p_device_id:secondDeviceId,p_revision:secondLatest.revision,p_snapshot:secondLatest.snapshot})).error,null)
    assert.equal((await person.rpc('update_business_cash_entry_mode',{p_business_id:businessId,p_mode:'received'})).error,null)
    const cashModeSnapshot=await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:deviceId})
    const cashModeLatest=cashModeSnapshot.data as {revision:number;snapshot:Json}
    assert.equal((await person.rpc('acknowledge_business_device_sync',{p_business_id:businessId,p_device_id:deviceId,p_revision:cashModeLatest.revision,p_snapshot:cashModeLatest.snapshot})).error,null)
    const secondCashModeSnapshot=await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:secondDeviceId})
    const secondCashModeLatest=secondCashModeSnapshot.data as {revision:number;snapshot:Json}
    assert.equal((await person.rpc('acknowledge_business_device_sync',{p_business_id:businessId,p_device_id:secondDeviceId,p_revision:secondCashModeLatest.revision,p_snapshot:secondCashModeLatest.snapshot})).error,null)
    assert.equal((await person.rpc('update_business_payment_timing',{p_business_id:businessId,p_service_mode:'counter',p_timing:'before_service'})).error,null)
    const beforeServiceAccount=await person.rpc('create_business_account',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_name:'Cobro antes de entregar',p_service_mode:'counter',
    })
    assert.equal(beforeServiceAccount.error,null)
    const beforeServiceItem=await person.rpc('add_business_account_item',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_account_id:beforeServiceAccount.data!.id,p_product_id:product.data!,p_quantity:null,p_amount:'2000',p_delivered:false,
    })
    assert.equal(beforeServiceItem.error,null)
    assert.ok((await person.rpc('mark_business_item_delivered',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_item_id:beforeServiceItem.data!.id,
    })).error,'before-service mode blocks delivery before payment')
    const beforeServicePayment=await person.rpc('pay_business_account',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_account_id:beforeServiceAccount.data!.id,p_received:'2000',
    })
    assert.equal(beforeServicePayment.error,null)
    assert.equal((await person.rpc('mark_business_item_delivered',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_item_id:beforeServiceItem.data!.id,
    })).error,null,'the paid account can finish service afterward')
    const receivedAccount=await person.rpc('create_business_account',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_name:'Mostrador con cambio',p_service_mode:'takeout',p_linked_from:account.data!.id,
    })
    assert.equal(receivedAccount.error,null)
    const receivedItem=await person.rpc('add_business_account_item',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_account_id:receivedAccount.data!.id,p_product_id:product.data!,p_quantity:null,p_amount:'2000',p_delivered:true,
    })
    assert.equal(receivedItem.error,null)
    const changePayment=await person.rpc('pay_business_account',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_account_id:receivedAccount.data!.id,p_received:'5000',
    })
    assert.deepEqual({total:changePayment.data?.total_minor_units,received:changePayment.data?.received_minor_units,change:changePayment.data?.change_minor_units},{total:'2000',received:'5000',change:'3000'})
    const refundSetupSnapshot=await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:deviceId})
    const refundSetupLatest=refundSetupSnapshot.data as {revision:number;snapshot:Json}
    assert.equal((await person.rpc('acknowledge_business_device_sync',{p_business_id:businessId,p_device_id:deviceId,p_revision:refundSetupLatest.revision,p_snapshot:refundSetupLatest.snapshot})).error,null)
    const secondRefundSetupSnapshot=await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:secondDeviceId})
    const secondRefundSetupLatest=secondRefundSetupSnapshot.data as {revision:number;snapshot:Json}
    assert.equal((await person.rpc('acknowledge_business_device_sync',{p_business_id:businessId,p_device_id:secondDeviceId,p_revision:secondRefundSetupLatest.revision,p_snapshot:secondRefundSetupLatest.snapshot})).error,null)
    const disabledCancellation=await person.rpc('cancel_paid_business_item',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_item_id:receivedItem.data!.id,p_reason:'Cancelar sin permiso de devolución'})
    assert.match(disabledCancellation.error?.message??'',/deshabilita reembolsos/,'disabled refunds explain why a paid product cannot be cancelled')
    assert.equal((await person.rpc('update_business_refund_mode',{p_business_id:businessId,p_mode:'total_only'})).error,null)
    const noItemRefund=await person.rpc('create_business_refund',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_payment_id:changePayment.data!.id,p_item_id:receivedItem.data!.id,p_quantity:null,p_reason:'Configuración solo permite total'})
    assert.ok(noItemRefund.error,'total-only setting rejects a line refund')
    assert.ok((await person.rpc('cancel_paid_business_item',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_item_id:receivedItem.data!.id,p_reason:'Sin reembolso'})).error,'cannot cancel a paid product before its refund')
    const refundOperationId=randomUUID()
    const refundRecordedAt=new Date(Date.now()-60_000).toISOString()
    const refund=await person.rpc('create_business_refund',{p_operation_id:refundOperationId,p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_payment_id:changePayment.data!.id,p_item_id:null,p_quantity:null,p_reason:'Cliente devolvió el pedido',p_recorded_at:refundRecordedAt})
    assert.equal(refund.error,null)
    assert.equal(refund.data?.amount_minor_units,'2000','net refund is the paid total, not the tendered cash')
    assert.equal(refund.data?.register_id,cash.data!.id,'refund leaves through the currently open register')
    assert.equal(refund.data?.device_id,deviceId,'refund retains the originating device')
    assert.equal(Date.parse(refund.data!.recorded_at),Date.parse(refundRecordedAt),'offline operation time survives synchronization')
    assert.ok(Date.parse(refund.data!.created_at)>Date.parse(refundRecordedAt),'server receipt time remains separately recorded')
    const cancellationOperationId=randomUUID()
    const cancellationRecordedAt=new Date(Date.now()-60_000).toISOString()
    const cancellation=await person.rpc('cancel_paid_business_item',{p_operation_id:cancellationOperationId,p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_item_id:receivedItem.data!.id,p_reason:'Cliente devolvió el producto',p_recorded_at:cancellationRecordedAt})
    assert.equal(cancellation.error,null)
    assert.equal((await person.rpc('cancel_paid_business_item',{p_operation_id:cancellationOperationId,p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_item_id:receivedItem.data!.id,p_reason:'Cliente devolvió el producto',p_recorded_at:cancellationRecordedAt})).data?.id,cancellation.data?.id,'retry does not duplicate a cancellation')
    assert.equal((await person.rpc('create_business_refund',{p_operation_id:refundOperationId,p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_payment_id:changePayment.data!.id,p_item_id:null,p_quantity:null,p_reason:'Cliente devolvió el pedido',p_recorded_at:refundRecordedAt})).data?.id,refund.data?.id,'retry reuses one physical cash outflow')
    assert.ok((await person.rpc('create_business_refund',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_payment_id:changePayment.data!.id,p_item_id:null,p_quantity:null,p_reason:'Duplicado'})).error,'cannot refund more than the amount paid')
    const correction=await person.rpc('correct_business_payment',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_payment_id:changePayment.data!.id,p_received:'6000',p_reason:'Se capturó mal el efectivo recibido'})
    assert.equal(correction.error,null)
    const correctedReceipt=await person.rpc('get_business_receipt',{p_account_id:receivedAccount.data!.id})
    assert.equal((correctedReceipt.data as {payment:{received_minor_units:string}}).payment.received_minor_units,'5000','record correction does not overwrite the original or issue cash')
    const auditedReceipt=correctedReceipt.data as {refunds:{id:string;actor:string;permission:string;device_id:string}[];corrections:{received_minor_units:string;actor:string;permission:string;device_id:string}[]}
    assert.equal(auditedReceipt.refunds.length,1)
    assert.equal(auditedReceipt.refunds[0].actor,login.data.user!.email)
    assert.equal(auditedReceipt.refunds[0].permission,'cash.collect')
    assert.equal(auditedReceipt.refunds[0].device_id,deviceId)
    assert.equal(auditedReceipt.corrections[0].received_minor_units,'6000')
    assert.equal(auditedReceipt.corrections[0].actor,login.data.user!.email)
    assert.equal(auditedReceipt.corrections[0].permission,'cash.collect')
    assert.equal(auditedReceipt.corrections[0].device_id,deviceId)
    const afterRefundSnapshot=await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:deviceId})
    const afterRefundLatest=afterRefundSnapshot.data as {revision:number;snapshot:Json}
    assert.equal((await person.rpc('acknowledge_business_device_sync',{p_business_id:businessId,p_device_id:deviceId,p_revision:afterRefundLatest.revision,p_snapshot:afterRefundLatest.snapshot})).error,null)
    const secondAfterRefundSnapshot=await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:secondDeviceId})
    const secondAfterRefundLatest=secondAfterRefundSnapshot.data as {revision:number;snapshot:Json}
    assert.equal((await person.rpc('acknowledge_business_device_sync',{p_business_id:businessId,p_device_id:secondDeviceId,p_revision:secondAfterRefundLatest.revision,p_snapshot:secondAfterRefundLatest.snapshot})).error,null)
    assert.equal((await person.rpc('update_business_refund_mode',{p_business_id:businessId,p_mode:'total_and_items'})).error,null)
    const quantityProduct=await person.rpc('save_business_product',{p_business_id:businessId,p_product_id:null,p_name:'Café por unidad',p_price_minor_units:'500',p_sale_mode:'quantity',p_active:true})
    assert.equal(quantityProduct.error,null)
    const quantityAccount=await person.rpc('create_business_account',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_name:'Devolución parcial',p_service_mode:'takeout'})
    const quantityItem=await person.rpc('add_business_account_item',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_account_id:quantityAccount.data!.id,p_product_id:quantityProduct.data!,p_quantity:3,p_amount:null,p_delivered:true})
    const quantityPayment=await person.rpc('pay_business_account',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_account_id:quantityAccount.data!.id,p_received:'1500'})
    assert.equal(quantityPayment.error,null)
    const partialRefund=await person.rpc('create_business_refund',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_payment_id:quantityPayment.data!.id,p_item_id:quantityItem.data!.id,p_quantity:2,p_reason:'Dos unidades devueltas'})
    assert.equal(partialRefund.data?.amount_minor_units,'1000')
    assert.ok((await person.rpc('create_business_refund',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_payment_id:quantityPayment.data!.id,p_item_id:quantityItem.data!.id,p_quantity:2,p_reason:'Supera las unidades restantes'})).error,'partial refunds cannot exceed unrefunded quantity')
    const remainderRefund=await person.rpc('create_business_refund',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_payment_id:quantityPayment.data!.id,p_item_id:null,p_quantity:null,p_reason:'Se devuelve el resto'})
    assert.equal(remainderRefund.data?.amount_minor_units,'500','total refund uses the remaining paid amount only')
    const conflictAccount=await person.rpc('create_business_account',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_name:'Reembolsos offline',p_service_mode:'takeout'})
    const conflictItem=await person.rpc('add_business_account_item',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_account_id:conflictAccount.data!.id,p_product_id:quantityProduct.data!,p_quantity:3,p_amount:null,p_delivered:true})
    const conflictPayment=await person.rpc('pay_business_account',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_account_id:conflictAccount.data!.id,p_received:'1500'})
    assert.equal((await person.rpc('create_business_refund',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_payment_id:conflictPayment.data!.id,p_item_id:conflictItem.data!.id,p_quantity:1,p_reason:'Primera devolución offline'})).error,null)
    assert.equal((await person.rpc('create_business_refund',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:secondDeviceId,p_actor_id:login.data.user!.id,p_payment_id:conflictPayment.data!.id,p_item_id:conflictItem.data!.id,p_quantity:1,p_reason:'Segunda devolución offline'})).error,null)
    const conflictReceipt=await person.rpc('get_business_receipt',{p_account_id:conflictAccount.data!.id})
    const conflictingRefunds=(conflictReceipt.data as {refunds:{needs_review:boolean;device_id:string}[]}).refunds
    assert.equal(conflictingRefunds.every((row)=>row.needs_review),true,'refunds originating from different devices are flagged for human review')
    assert.deepEqual(new Set(conflictingRefunds.map((row)=>row.device_id)),new Set([deviceId,secondDeviceId]))
    const refundReviewQueue=await person.rpc('list_business_refund_review_queue',{p_business_id:businessId})
    assert.equal(refundReviewQueue.data?.length,1,'cross-device refund conflicts enter the review queue')
    const duplicateOperationId=refundReviewQueue.data![0].refunds as {operation_id:string}[]
    assert.equal((await person.rpc('review_business_refund_conflict',{p_business_id:businessId,p_payment_id:conflictPayment.data!.id,p_outcome:'duplicate',p_duplicate_operation_id:duplicateOperationId[0].operation_id,p_reason:'Un solo reembolso físico'})).error,null)
    assert.equal((await person.rpc('list_business_refund_review_queue',{p_business_id:businessId})).data?.length,0,'review removes the conflict from the active queue')
    const refundHistory=await person.rpc('list_business_refund_review_history',{p_business_id:businessId})
    assert.equal(refundHistory.data?.[0].outcome,'duplicate')
    assert.equal(refundHistory.data?.[0].permission,'operations.review')
    assert.equal((await person.rpc('get_business_receipt',{p_account_id:conflictAccount.data!.id})).error,null,'both original refund records remain readable after review')
    const emptyAccount=await person.rpc('create_business_account',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_name:'Cuenta sin cobro',p_service_mode:'takeout',
    })
    assert.equal(emptyAccount.error,null)
    const cancelled=await person.rpc('cancel_empty_business_account',{
      p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,
      p_account_id:emptyAccount.data!.id,p_reason:'El cliente se retiró antes de pedir',
    })
    assert.equal(cancelled.error,null)
    assert.equal(cancelled.data?.status,'cancelled','an empty account can close without creating a payment')
    assert.equal(cancelled.data?.cancellation_reason,'El cliente se retiró antes de pedir')
    const stillOpenItem=await person.rpc('add_business_account_item',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_account_id:linkedAccount.data!.id,p_product_id:product.data!,p_quantity:null,p_amount:'2000',p_delivered:true})
    assert.equal(stillOpenItem.error,null)
    const entryOperationId=randomUUID()
    const entryRecordedAt=new Date().toISOString()
    const cashEntry=await person.rpc('create_business_cash_movement',{p_operation_id:entryOperationId,p_business_id:businessId,p_register_id:cash.data!.id,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_direction:'in',p_amount:'1000',p_reason:'Añadir cambio',p_recorded_at:entryRecordedAt})
    assert.equal(cashEntry.error,null)
    assert.equal(cashEntry.data?.time_zone_at_operation,'America/Bogota')
    assert.equal(cashEntry.data?.day_start_at_operation,'04:00:00')
    assert.equal(cashEntry.data?.operational_day,new Date(Date.parse(entryRecordedAt)-9*60*60_000).toISOString().slice(0,10))
    assert.equal((await person.rpc('create_business_cash_movement',{p_operation_id:entryOperationId,p_business_id:businessId,p_register_id:cash.data!.id,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_direction:'in',p_amount:'1000',p_reason:'Añadir cambio',p_recorded_at:entryRecordedAt})).data?.id,cashEntry.data?.id,'retry does not count a movement twice')
    assert.equal((await person.rpc('create_business_cash_movement',{p_operation_id:randomUUID(),p_business_id:businessId,p_register_id:cash.data!.id,p_device_id:secondDeviceId,p_actor_id:login.data.user!.id,p_direction:'out',p_amount:'500',p_reason:'Retirar cambio'})).error,null)
    const cashSummary=await person.rpc('get_business_cash_summary',{p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id})
    assert.equal((cashSummary.data as {expected_amount_minor_units:string}).expected_amount_minor_units,'10500','a reviewed duplicate remains in history but is excluded from net cash')
    assert.equal((await person.rpc('review_business_refund_conflict',{p_business_id:businessId,p_payment_id:conflictPayment.data!.id,p_outcome:'two_returns',p_duplicate_operation_id:null,p_reason:'Confirmadas dos devoluciones físicas'})).error,null)
    const twoReturnSummary=await person.rpc('get_business_cash_summary',{p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id})
    assert.equal((twoReturnSummary.data as {expected_amount_minor_units:string}).expected_amount_minor_units,'10000','two physical refunds both remain in expected cash')
    const movement=((cashSummary.data as {movements:Array<{created_by:string;device_id:string;actor:string;permission:string}>}).movements)[0]
    assert.equal(movement.created_by,login.data.user!.id,'cash history identifies its responsible person')
    assert.equal(movement.actor,login.data.user!.email,'cash history exposes the responsible person in the UI')
    assert.equal(movement.device_id,deviceId,'cash history identifies the participating device')
    assert.equal(movement.permission,'cash.collect','cash history preserves the permission used')
    const doubtfulMovementIds=[randomUUID(),randomUUID()]
    for(const [index,operationId] of doubtfulMovementIds.entries()){
      const recordedAt=new Date(Date.now()-(10+index*10)*60_000).toISOString()
      assert.equal((await person.rpc('create_business_cash_movement',{p_operation_id:operationId,p_business_id:businessId,p_register_id:cash.data!.id,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_direction:'in',p_amount:'1',p_reason:`Hora dudosa ${index+1}`,p_recorded_at:recordedAt})).error,null)
    }
    assert.ok((await person.rpc('close_business_cash',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_counted_amount:'10000'})).error,'partial close is blocked while participants can still operate')
    assert.equal((await person.rpc('finish_business_cash_participation',{p_register_id:cash.data!.id,p_device_id:deviceId,p_actor_id:login.data.user!.id})).error,null)
    assert.ok((await person.rpc('close_business_cash',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_counted_amount:'10000'})).error,'one finished device does not close a shared register')
    assert.equal((await person.rpc('finish_business_cash_participation',{p_register_id:cash.data!.id,p_device_id:secondDeviceId,p_actor_id:login.data.user!.id})).error,null)
    assert.match((await person.rpc('create_business_cash_movement',{p_operation_id:randomUUID(),p_business_id:businessId,p_register_id:cash.data!.id,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_direction:'out',p_amount:'1',p_reason:'Movimiento después de terminar'})).error?.message??'',/no puede registrar más movimientos/)
    const timeReviewQueue=await person.rpc('list_business_time_review_queue',{p_business_id:businessId})
    assert.equal(timeReviewQueue.data?.length,2,'the five-minute threshold surfaces doubtful operation times')
    assert.equal((await person.rpc('close_business_cash',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:secondDeviceId,p_actor_id:login.data.user!.id,p_counted_amount:'9502'})).error?.message,'Hay horas dudosas pendientes de revisar','the server blocks close until time review is complete')
    const acceptedTime=timeReviewQueue.data!.find((item)=>item.operation_id===doubtfulMovementIds[0])!
    const correctedTime=timeReviewQueue.data!.find((item)=>item.operation_id===doubtfulMovementIds[1])!
    assert.equal((await person.rpc('review_business_operation_time',{p_business_id:businessId,p_source:acceptedTime.source,p_operation_id:acceptedTime.operation_id,p_decision:'accepted',p_corrected_at:null,p_reason:'Hora confirmada con responsable'})).error,null)
    assert.equal((await person.rpc('review_business_operation_time',{p_business_id:businessId,p_source:correctedTime.source,p_operation_id:correctedTime.operation_id,p_decision:'corrected',p_corrected_at:new Date().toISOString(),p_reason:'Hora ajustada según recibo'})).error,null)
    assert.equal((await person.rpc('list_business_time_review_queue',{p_business_id:businessId})).data?.length,0)
    assert.equal((await person.rpc('list_business_operation_time_review_history',{p_business_id:businessId})).data?.length,2,'both time decisions remain auditable')
    assert.equal((await person.rpc('list_business_operation_time_review_history',{p_business_id:businessId})).data?.every((row)=>row.permission==='operations.review'),true)
    const closeOperationId=randomUUID()
    const closedCash=await person.rpc('close_business_cash',{p_operation_id:closeOperationId,p_business_id:businessId,p_device_id:secondDeviceId,p_actor_id:login.data.user!.id,p_counted_amount:'9502'})
    assert.equal(closedCash.error,null,'a different participating device with close permission can close')
    assert.equal(closedCash.data?.expected_amount_minor_units,'10002')
    assert.equal(closedCash.data?.difference_minor_units,'-500')
    assert.equal((await person.rpc('close_business_cash',{p_operation_id:closeOperationId,p_business_id:businessId,p_device_id:secondDeviceId,p_actor_id:login.data.user!.id,p_counted_amount:'9502'})).data?.id,cash.data!.id,'retry preserves one close and its difference')
    assert.ok((await person.rpc('list_business_accounts',{p_business_id:businessId})).data?.some((row)=>row.id===linkedAccount.data!.id),'closing cash leaves the unpaid account open')
    for(const participantDeviceId of [deviceId,secondDeviceId]){
      const fresh=await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:participantDeviceId})
      const latest=fresh.data as {revision:number;snapshot:Json}
      assert.equal((await person.rpc('acknowledge_business_device_sync',{p_business_id:businessId,p_device_id:participantDeviceId,p_revision:latest.revision,p_snapshot:latest.snapshot})).error,null)
    }
    const nextRegister=await person.rpc('open_business_cash',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:secondDeviceId,p_actor_id:login.data.user!.id,p_opening_amount:'1000',p_participating_device_ids:[deviceId,secondDeviceId]})
    assert.equal(nextRegister.error,null)
    const nextTurnPayment=await person.rpc('pay_business_account',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:secondDeviceId,p_actor_id:login.data.user!.id,p_account_id:linkedAccount.data!.id,p_received:'2000'})
    assert.equal(nextTurnPayment.error,null,'an unpaid account can be paid from the next open register')
    assert.equal(nextTurnPayment.data?.register_id,nextRegister.data?.id)
    const offlineId = randomUUID()
    const offlineBody = {
      label: 'Creada con PIN local', originUserId: login.data.user!.id, originDeviceId: deviceId,
      reportedCreatedAt: new Date().toISOString(),
    }
    const offlineOperation = await person.rpc('create_test_operation', {
      p_operation_id: offlineId, p_business_id: businessId, p_body: offlineBody,
    })
    assert.equal(offlineOperation.error, null)
    assert.deepEqual(offlineOperation.data?.body, offlineBody, 'the synced record preserves its offline person and device')
    const spoofedActor = await person.rpc('create_test_operation', {
      p_operation_id: randomUUID(), p_business_id: businessId,
      p_body: { ...offlineBody, originUserId: randomUUID() },
    })
    assert.equal(spoofedActor.error?.code, '42501', 'the actor must appear in this device authorization')
    assert.equal((await person.rpc('create_test_operation', {
      p_operation_id: randomUUID(), p_business_id: businessId,
      p_body: { ...offlineBody, reportedCreatedAt: new Date(Date.parse(authorization.data.expires_at) + 1000).toISOString() },
    })).error?.code, '42501', 'an operation created after the device authorization expired is rejected')
    assert.equal((await person.rpc('create_test_operation', {
      p_operation_id: randomUUID(), p_business_id: businessId,
      p_body: { label: 'Origen incompleto', originUserId: login.data.user!.id },
    })).error?.code, '23514', 'origin actor and device must be supplied together')
    assert.equal((await person.rpc('update_business_setup', {
      p_business_id: businessId, p_name: 'Negocio con reglas', p_accent: 'lavanda', p_currency: 'USD',
      p_locale: 'es-CO', p_time_zone: 'America/Bogota', p_day_start: '04:00:00', p_enabled_modules: ['pedidos','mesas','gastos'],
    })).error?.code,'55000','module activation waits for the prepared devices to sync')
    const refreshedDeviceSnapshot = await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:deviceId})
    assert.equal(refreshedDeviceSnapshot.error,null)
    const currentRevision = await person.from('test_businesses').select('configuration_revision').eq('id',businessId).single()
    assert.equal((refreshedDeviceSnapshot.data as {revision:number}).revision, currentRevision.data?.configuration_revision)
    assert.deepEqual((refreshedDeviceSnapshot.data as {snapshot:{business:{enabled_modules:string[]}}}).snapshot.business.enabled_modules,['pedidos','mesas'])
    assert.equal((await person.rpc('update_business_setup',{
      p_business_id: businessId,p_name:'Negocio con reglas',p_accent:'rosa',p_currency:'USD',p_locale:'es-CO',
      p_time_zone:'America/Bogota',p_day_start:'04:00:00',p_enabled_modules:['pedidos','mesas'],
    })).error,null)
    assert.equal((await person.rpc('acknowledge_business_device_sync',{
      p_business_id:businessId,p_device_id:deviceId,
      p_revision:(refreshedDeviceSnapshot.data as {revision:number}).revision,
      p_snapshot:(refreshedDeviceSnapshot.data as {snapshot:Record<string,unknown>}).snapshot as Json,
    })).error?.code,'40001','a stale snapshot cannot acknowledge a newer configuration')
    const latestDeviceSnapshot = await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:deviceId})
    assert.equal((await person.rpc('acknowledge_business_device_sync',{
      p_business_id:businessId,p_device_id:deviceId,
      p_revision:(latestDeviceSnapshot.data as {revision:number}).revision,
      p_snapshot:(latestDeviceSnapshot.data as {snapshot:Record<string,unknown>}).snapshot as Json,
    })).error,null)
    const latestSecondDeviceSnapshot=await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:secondDeviceId})
    assert.equal((await person.rpc('acknowledge_business_device_sync',{
      p_business_id:businessId,p_device_id:secondDeviceId,
      p_revision:(latestSecondDeviceSnapshot.data as {revision:number}).revision,
      p_snapshot:(latestSecondDeviceSnapshot.data as {snapshot:Record<string,unknown>}).snapshot as Json,
    })).error,null)
    assert.equal((await person.rpc('update_business_setup', {
      p_business_id: businessId,p_name:'Negocio con reglas',p_accent:'rosa',p_currency:'USD',p_locale:'es-CO',
      p_time_zone:'America/Bogota',p_day_start:'04:00:00',p_enabled_modules:['pedidos','mesas','gastos'],
    })).error,null,'a sensitive module change is accepted once every prepared phone confirms the current revision')
    assert.equal((await person.rpc('update_business_setup', {
      p_business_id: businessId,p_name:'Negocio con reglas',p_accent:'rosa',p_currency:'USD',p_locale:'es-CO',
      p_time_zone:'America/Bogota',p_day_start:'04:00:00',p_enabled_modules:['pedidos','mesas'],
    })).error?.code,'55000','module deactivation waits until the prepared device syncs or is declared lost')
    const currentDeviceSnapshot=await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:deviceId})
    assert.equal((await person.rpc('acknowledge_business_device_sync',{
      p_business_id:businessId,p_device_id:deviceId,
      p_revision:(currentDeviceSnapshot.data as {revision:number}).revision,
      p_snapshot:(currentDeviceSnapshot.data as {snapshot:Record<string,unknown>}).snapshot as Json,
    })).error,null)
    const currentSecondDeviceSnapshot=await person.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:secondDeviceId})
    assert.equal((await person.rpc('acknowledge_business_device_sync',{
      p_business_id:businessId,p_device_id:secondDeviceId,
      p_revision:(currentSecondDeviceSnapshot.data as {revision:number}).revision,
      p_snapshot:(currentSecondDeviceSnapshot.data as {snapshot:Record<string,unknown>}).snapshot as Json,
    })).error,null)
    assert.equal((await person.rpc('update_business_setup', {
      p_business_id: businessId, p_name: 'Negocio con reglas', p_accent: 'lavanda', p_currency: 'USD',
      p_locale: 'es-CO', p_time_zone: 'America/Bogota', p_day_start: '04:00:00', p_enabled_modules: ['pedidos','mesas'],
    })).error,null,'a live device that synced the current configuration no longer blocks module deactivation')

    const teammate = client()
    const teamEmail = `nomos-team-${randomUUID()}@example.test`
    const teamPassword = `Local-${randomUUID()}!`
    assert.equal((await teammate.auth.signUp({ email: teamEmail, password: teamPassword })).error, null)
    assert.equal((await person.rpc('add_business_member_by_email', { p_business_id: businessId, p_email: teamEmail })).error, null)
    const readonlyPerson = client()
    const readonlyEmail = `nomos-readonly-${randomUUID()}@example.test`
    const readonlyPassword = `Local-${randomUUID()}!`
    const readonlySignup = await readonlyPerson.auth.signUp({ email: readonlyEmail, password: readonlyPassword })
    assert.equal(readonlySignup.error, null)
    assert.equal((await person.rpc('add_business_member_by_email', { p_business_id: businessId, p_email: readonlyEmail })).error, null)
    const members = await person.rpc('list_business_members', { p_business_id: businessId })
    assert.equal(members.error, null)
    const member = members.data?.find((item) => item.email === teamEmail)
    assert.deepEqual(member?.permissions, {}, 'adding a team member grants no operational permissions')
    assert.equal((await teammate.rpc('prepare_business_device', {
      p_business_id: businessId, p_device_id: randomUUID(), p_name: 'No autorizado',
      p_user_ids: [member!.user_id], p_turn_ends_at: turnEnd,
    })).error?.code, '42501', 'membership does not authorize a device')
    assert.equal((await person.rpc('set_business_member_permissions', {
      p_business_id: businessId, p_user_id: member!.user_id, p_permissions: { 'inventory.write': true, 'orders.write': true },
    })).error, null)
    const updatedMembers = await person.rpc('list_business_members', { p_business_id: businessId })
    assert.deepEqual(updatedMembers.data?.find((item) => item.email === teamEmail)?.permissions, { 'inventory.write': true, 'orders.write': true })
    assert.equal((await teammate.from('business_members').select('can_write').eq('business_id', businessId).single()).data?.can_write, true, 'order permission grants the legacy sync write capability')
    const sharedDeviceId = randomUUID()
    const sharedAuthorization = await person.rpc('prepare_business_device', {
      p_business_id: businessId, p_device_id: sharedDeviceId, p_name: 'Celular compartido',
      p_user_ids: [login.data.user!.id, member!.user_id, readonlySignup.data.user!.id], p_turn_ends_at: turnEnd,
    })
    assert.equal(sharedAuthorization.error, null)
    assert.equal((await teammate.auth.signInWithPassword({ email: teamEmail, password: teamPassword })).error, null)
    assert.equal((await readonlyPerson.auth.signInWithPassword({ email: readonlyEmail, password: readonlyPassword })).error, null)
    assert.equal((await readonlyPerson.from('business_members').select('can_write').eq('business_id', businessId).single()).data?.can_write, false)
    assert.equal((await readonlyPerson.rpc('review_business_refund_conflict',{p_business_id:businessId,p_payment_id:conflictPayment.data!.id,p_outcome:'two_returns',p_duplicate_operation_id:null,p_reason:'Sin permiso de revisión'})).error?.code,'42501','refund review requires its dedicated permission')
    const teammateOperationId = randomUUID()
    const teammateBody = {
      label: 'Guardada por persona autorizada con PIN', originUserId: member!.user_id,
      originDeviceId: sharedDeviceId, reportedCreatedAt: new Date().toISOString(),
    }
    const teammateOperation = await teammate.rpc('create_test_operation', {
      p_operation_id: teammateOperationId, p_business_id: businessId, p_body: teammateBody,
    })
    assert.equal(teammateOperation.error, null, 'an authorized team member can sync as their local PIN session')
    const sharedRetry = await readonlyPerson.rpc('create_test_operation', {
      p_operation_id: teammateOperation.data!.operation_id, p_business_id: businessId,
      p_body: teammateOperation.data!.body,
    })
    assert.equal(sharedRetry.error, null, 'a read-only session can sync and retry an authorized operator’s pending operation')
    assert.equal((await person.rpc('set_business_member_permissions', {
      p_business_id: businessId,p_user_id:member!.user_id,p_permissions:{'inventory.write':true},
    })).error,null)
    assert.equal((await teammate.rpc('create_test_operation', {
      p_operation_id:randomUUID(),p_business_id:businessId,
      p_body:{...teammateBody,label:'Creada antes de recibir el cambio'},
    })).error,null,'the last synced permission snapshot remains in force until this device syncs')
    const updatedSnapshot = await readonlyPerson.rpc('get_business_device_snapshot',{p_business_id:businessId,p_device_id:sharedDeviceId})
    assert.deepEqual((updatedSnapshot.data as {snapshot:{members:Record<string,Record<string,boolean>>}}).snapshot.members[member!.user_id],{'inventory.write':true})
    assert.equal((await readonlyPerson.rpc('acknowledge_business_device_sync',{
      p_business_id:businessId,p_device_id:sharedDeviceId,
      p_revision:(updatedSnapshot.data as {revision:number}).revision,
      p_snapshot:(updatedSnapshot.data as {snapshot:Record<string,unknown>}).snapshot as Json,
    })).error,null)
    assert.equal((await teammate.rpc('create_test_operation', {
      p_operation_id:randomUUID(),p_business_id:businessId,p_body:{...teammateBody,label:'Después de revocar Pedido'},
    })).error?.code,'42501','updated permissions apply after sync')
    assert.equal((await readonlyPerson.rpc('create_test_operation', {
      p_operation_id:teammateOperation.data!.operation_id,p_business_id:businessId,p_body:teammateOperation.data!.body,
    })).error,null,'a retry of the already received operation remains idempotent after permission changes')
    assert.equal((await person.rpc('finish_business_cash_participation',{p_register_id:nextRegister.data!.id,p_device_id:deviceId,p_actor_id:login.data.user!.id})).error,null)
    assert.equal((await person.rpc('finish_business_cash_participation',{p_register_id:nextRegister.data!.id,p_device_id:secondDeviceId,p_actor_id:login.data.user!.id})).error,null)
    const closedNextRegister=await person.rpc('close_business_cash',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:deviceId,p_actor_id:login.data.user!.id,p_counted_amount:'1000'})
    assert.equal(closedNextRegister.error,null)
    assert.equal((await person.rpc('revoke_business_device', {
      p_business_id: businessId, p_device_id: sharedAuthorization.data!.id, p_lost: false, p_reason: '',
    })).error, null)
    assert.equal((await readonlyPerson.rpc('acknowledge_business_device_revocation', {
      p_business_id: businessId, p_device_id: sharedDeviceId,
    })).error, null)

    assert.equal((await person.rpc('revoke_business_device', {
      p_business_id: businessId, p_device_id: authorization.data.id, p_lost: false, p_reason: '',
    })).error, null)
    assert.equal((await person.rpc('revoke_business_device', {
      p_business_id: businessId, p_device_id: secondDeviceAuthorization.data!.id, p_lost: false, p_reason: '',
    })).error, null)
    assert.equal((await person.rpc('get_business_device_authorization', {p_business_id:businessId,p_device_id:deviceId})).data?.[0].status,'revoked')
    assert.equal((await person.rpc('update_business_setup', {
      p_business_id: businessId, p_name: 'Negocio con reglas', p_accent: 'lavanda', p_currency: 'USD',
      p_locale: 'es-CO', p_time_zone: 'America/Bogota', p_day_start: '04:00:00', p_enabled_modules: ['pedidos','mesas','gastos'],
    })).error?.code,'55000','revocation does not unblock a module until the device acknowledges it')
    assert.equal((await person.rpc('acknowledge_business_device_revocation',{p_business_id:businessId,p_device_id:deviceId})).error,null)
    assert.equal((await person.rpc('acknowledge_business_device_revocation',{p_business_id:businessId,p_device_id:secondDeviceId})).error,null)
    assert.equal((await person.rpc('update_business_setup', {
      p_business_id: businessId, p_name: 'Negocio con reglas', p_accent: 'lavanda', p_currency: 'USD',
      p_locale: 'es-CO', p_time_zone: 'America/Bogota', p_day_start: '04:00:00', p_enabled_modules: ['pedidos','mesas','gastos'],
    })).error,null,'an acknowledged revocation allows safe module activation')
    const lostDevice = await person.rpc('prepare_business_device', {
      p_business_id: businessId,p_device_id:randomUUID(),p_name:'Celular perdido',p_user_ids:[login.data.user!.id],p_turn_ends_at:turnEnd,
    })
    assert.equal(lostDevice.error,null)
    assert.equal((await person.rpc('revoke_business_device', {
      p_business_id: businessId, p_device_id: lostDevice.data!.id, p_lost: true, p_reason: 'No aparece al cierre',
    })).error, null)
    assert.equal((await person.rpc('list_business_devices', { p_business_id: businessId })).data?.[0].status, 'lost')

    const currencyChange = await person.rpc('update_business_setup', {
      p_business_id: businessId, p_name: 'Negocio con reglas', p_accent: 'lavanda', p_currency: 'EUR',
      p_locale: 'es-CO', p_time_zone: 'America/Bogota', p_day_start: '04:00:00', p_enabled_modules: ['pedidos','mesas','gastos'],
    })
    assert.equal(currencyChange.error?.code, '22023', 'currency cannot change after the first amount operation')
    assert.equal((await person.rpc('update_business_setup',{
      p_business_id:businessId,p_name:'Negocio con reglas',p_accent:'lavanda',p_currency:'USD',p_locale:'es-CO',
      p_time_zone:'America/New_York',p_day_start:'04:00:00',p_enabled_modules:['pedidos','mesas','gastos'],
    })).error,null,'confirmed revocations and lost devices do not block a sensitive change')
    assert.deepEqual({time_zone_at_operation:cashEntry.data?.time_zone_at_operation,day_start_at_operation:cashEntry.data?.day_start_at_operation},
      {time_zone_at_operation:'America/Bogota',day_start_at_operation:'04:00:00'},'past operation configuration is not silently reclassified')

    const closeDeviceIds=[randomUUID(),randomUUID()]
    const closeDevices=await Promise.all(closeDeviceIds.map((id,index)=>person.rpc('prepare_business_device',{
      p_business_id:businessId,p_device_id:id,p_name:`Cierre ${index+1}`,p_user_ids:[login.data.user!.id],p_turn_ends_at:turnEnd,
    })))
    assert.equal(closeDevices.every((result)=>!result.error),true)
    const lostClose=await person.rpc('open_business_cash',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:closeDeviceIds[0],p_actor_id:login.data.user!.id,p_opening_amount:'0',p_participating_device_ids:closeDeviceIds})
    assert.equal(lostClose.error,null)
    const afterCloseOperation=await person.rpc('create_business_cash_movement',{p_operation_id:randomUUID(),p_business_id:businessId,p_register_id:lostClose.data!.id,p_device_id:closeDeviceIds[0],p_actor_id:login.data.user!.id,p_direction:'in',p_amount:'1',p_reason:'Operación recibida después del cierre',p_recorded_at:new Date(new Date(closedNextRegister.data!.closed_at!).getTime()-60_000).toISOString()})
    assert.equal(afterCloseOperation.error,null)
    const closedDayReview=await person.rpc('list_business_time_review_queue',{p_business_id:businessId})
    assert.ok(closedDayReview.data?.some((operation)=>operation.operation_id===afterCloseOperation.data?.operation_id),'an operation received after an actual close is reviewed even within the same operational day')
    assert.equal((await person.rpc('revoke_business_device',{p_business_id:businessId,p_device_id:closeDevices[1].data!.id,p_lost:true,p_reason:'No volvió a sincronizar'})).error,null)
    assert.equal((await person.rpc('finish_business_cash_participation',{p_register_id:lostClose.data!.id,p_device_id:closeDeviceIds[0],p_actor_id:login.data.user!.id})).error,null)
    const closeBlockedByTimeReview=await person.rpc('close_business_cash',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:closeDeviceIds[0],p_actor_id:login.data.user!.id,p_counted_amount:'0',p_lost_device_reason:'Intento de cierre con pendiente temporal'})
    assert.equal(closeBlockedByTimeReview.error?.message,'Hay horas dudosas pendientes de revisar')
    assert.equal((await person.rpc('review_business_operation_time',{p_business_id:businessId,p_source:'cash_movement',p_operation_id:afterCloseOperation.data!.operation_id,p_decision:'accepted',p_corrected_at:null,p_reason:'Se confirmó la hora recibida tras revisar el cierre previo'})).error,null)
    assert.equal((await person.rpc('close_business_cash',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:closeDeviceIds[0],p_actor_id:login.data.user!.id,p_counted_amount:'0'})).error?.message,'Justifica el cierre con celulares perdidos')
    const incompleteClose=await person.rpc('close_business_cash',{p_operation_id:randomUUID(),p_business_id:businessId,p_device_id:closeDeviceIds[0],p_actor_id:login.data.user!.id,p_counted_amount:'0',p_lost_device_reason:'No hay respuesta del mostrador; diferencia asumida como no verificada.'})
    assert.equal(incompleteClose.data?.review_status,'pending')
    assert.deepEqual(incompleteClose.data?.unresolved_device_ids,[closeDeviceIds[1]])
    assert.equal(incompleteClose.data?.closure_review_reason,'No hay respuesta del mostrador; diferencia asumida como no verificada.')
    assert.equal((await person.rpc('list_business_pending_cash_reviews',{p_business_id:businessId})).data?.length,1)
    assert.equal((await person.rpc('resolve_business_cash_review',{p_business_id:businessId,p_register_id:lostClose.data!.id,p_outcome:'irrecoverable',p_reason:'Se agotó la recuperación del equipo y se conserva el pendiente'})).error,null)
    assert.equal((await person.rpc('list_business_pending_cash_reviews',{p_business_id:businessId})).data?.length,0)
    assert.equal((await person.rpc('list_business_cash_review_history',{p_business_id:businessId})).data?.[0].permission,'operations.review')
    const recoveredLostDevice=await person.rpc('prepare_business_device',{p_business_id:businessId,p_device_id:closeDeviceIds[1],p_name:'Celular recuperado',p_user_ids:[login.data.user!.id],p_turn_ends_at:turnEnd})
    assert.equal(recoveredLostDevice.error,null)
    assert.equal((await person.rpc('list_business_pending_cash_reviews',{p_business_id:businessId})).data?.length,1,'a reappearing device reopens a cash review after an irrecoverable decision')
    assert.equal((await person.rpc('resolve_business_cash_review',{p_business_id:businessId,p_register_id:lostClose.data!.id,p_outcome:'irrecoverable',p_reason:'No se puede volver a declarar irrecuperable'})).error?.message,'El celular reapareció: sus operaciones requieren revisión antes de cerrar el caso')

    const denied = await teammate.rpc('update_business_setup', {
      p_business_id: businessId, p_name: 'Escalada', p_accent: 'rosa', p_currency: 'USD', p_locale: 'es-CO',
      p_time_zone: 'America/Bogota', p_day_start: '00:00:00', p_enabled_modules: ['pedidos'],
    })
    assert.equal(denied.error?.code, '42501', 'membership alone grants no settings permission')
  })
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
