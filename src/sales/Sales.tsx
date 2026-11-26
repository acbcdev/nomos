import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import type { Session } from '@supabase/supabase-js'
import { ArrowLeft, Banknote, Plus, ReceiptText, ShoppingBag } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { createBackendClient } from '@/backend/client'
import { currencyScale, formatMinorUnits, parseMinorUnits } from '@/business/money'
import { getLocalActiveUser, readLocalAuthorizations } from '@/devices/local-auth'
import type { LocalDeviceAuthorization } from '@/devices/local-auth'
import { refreshDeviceAuthorization } from '@/devices/refresh-authorization'
import { salesStorage } from './storage'
import type { SaleReceipt, SalesOperation, SalesSnapshot } from './storage'
import './sales.css'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const client = url && key ? createBackendClient(url, key) : null
type CashEntryMode = 'exact'|'received'
type Business = { id: string; name: string; currency: string; locale: string; enabled_modules: string[]; cash_entry_mode: CashEntryMode; counter_payment_timing: 'before_service'|'after_service'; takeout_payment_timing: 'before_service'|'after_service'; refund_mode:'disabled'|'total_only'|'total_and_items' }
type Product = { id: string; name: string; price_minor_units: string; sale_mode: 'quantity'|'amount' }
type Account = { id: string; name: string; service_mode: 'counter'|'takeout'; cash_entry_mode_at_open: CashEntryMode; payment_timing_at_open?: 'before_service'|'after_service'; status?:'open'|'paid'; created_at: string; serverId?: string }
type PaidAccount = { id: string; name: string; paid_at: string; serverId?: string }
type Line = { id: string; product_name: string; sale_mode: string; quantity: number|null; line_total_minor_units: string; service_status: string; serverId?: string }
type CashRegister = { id: string; business_id:string; opening_amount_minor_units: string; opened_at:string; participating_device_ids:string[]; closed_at:string|null; expected_amount_minor_units:string|null; counted_amount_minor_units:string|null; difference_minor_units:string|null; status:string }
type ParticipantDevice = { device_id: string; name: string; expires_at: string }
type CashSummary = { register:CashRegister; expected_amount_minor_units:string; time_review_pending:boolean; participants:Array<{device_id:string;name:string|null;finished_at:string|null}>; movements:Array<{direction:'in'|'out';amount_minor_units:string;reason:string;created_at:string;recorded_at:string;created_by:string;device_id:string;actor:string;permission:string}> }
type Receipt = SaleReceipt
function getDeviceId() { let id=localStorage.getItem('nomos-sync-device-id'); if(!id){id=crypto.randomUUID();localStorage.setItem('nomos-sync-device-id',id)} return id }
function errorOf(cause: unknown) { return cause instanceof Error ? cause.message : 'No se pudo completar la operación.' }
function minorUnitsInput(value:bigint,scale:number,decimal:string) {
  const digits=value.toString().padStart(scale+1,'0')
  return scale?`${digits.slice(0,-scale)}${decimal}${digits.slice(-scale)}`:digits
}

export function Sales() {
  useRegisterSW()
  const [session,setSession]=useState<Session|null>(null)
  const [business,setBusiness]=useState<Business|null>(null)
  const [authorization,setAuthorization]=useState<LocalDeviceAuthorization|null>(null)
  const [products,setProducts]=useState<Product[]>([])
  const [accounts,setAccounts]=useState<Account[]>([])
  const [paidAccounts,setPaidAccounts]=useState<PaidAccount[]>([])
  const [salesCache,setSalesCache]=useState<SalesSnapshot|null>(null)
  const [items,setItems]=useState<Line[]>([])
  const [cash,setCash]=useState<CashRegister|null>(null)
  const [cashSummary,setCashSummary]=useState<CashSummary|null>(null)
  const [participantDevices,setParticipantDevices]=useState<ParticipantDevice[]>([])
  const [participatingDeviceIds,setParticipatingDeviceIds]=useState<string[]>([])
  const [accountId,setAccountId]=useState('')
  const [accountName,setAccountName]=useState('Mostrador')
  const [serviceMode,setServiceMode]=useState<'counter'|'takeout'>('counter')
  const [lineServiceStatus,setLineServiceStatus]=useState<'delivered'|'pending'>('delivered')
  const [cancelReason,setCancelReason]=useState('')
  const [linkedFrom,setLinkedFrom]=useState<string|null>(null)
  const [openingAmount,setOpeningAmount]=useState('')
  const [movementDirection,setMovementDirection]=useState<'in'|'out'>('out')
  const [movementAmount,setMovementAmount]=useState('')
  const [movementReason,setMovementReason]=useState('')
  const [countedAmount,setCountedAmount]=useState('')
  const [selectedProduct,setSelectedProduct]=useState('')
  const [quantity,setQuantity]=useState('1')
  const [amount,setAmount]=useState('')
  const [received,setReceived]=useState('')
  const [receipt,setReceipt]=useState<Receipt|null>(null)
  const [receiptAccountId,setReceiptAccountId]=useState('')
  const [refundItemId,setRefundItemId]=useState('')
  const [refundQuantity,setRefundQuantity]=useState('1')
  const [refundReason,setRefundReason]=useState('')
  const [correctionReceived,setCorrectionReceived]=useState('')
  const [correctionReason,setCorrectionReason]=useState('')
  const [cancelItemId,setCancelItemId]=useState('')
  const [cancelItemReason,setCancelItemReason]=useState('')
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [working,setWorking]=useState(false)
  const [isOnline,setOnline]=useState(navigator.onLine)
  const [pendingSalesCount,setPendingSalesCount]=useState(0)
  const [device]=useState(getDeviceId)
  const actorId=authorization ? getLocalActiveUser(authorization.businessId) : null
  const selected=products.find((product)=>product.id===selectedProduct)
  const selectedAccount=accounts.find((account)=>account.id===accountId)
  const cashEntryMode=selectedAccount?.cash_entry_mode_at_open??business?.cash_entry_mode??'received'
  const paymentTiming=selectedAccount?.payment_timing_at_open??((selectedAccount?.service_mode??serviceMode)==='counter'?business?.counter_payment_timing:business?.takeout_payment_timing)??'before_service'
  const localPerson=authorization?.authorizedUsers.find((person)=>person.id===actorId)
  const offlineAllowed=()=>Boolean(authorization?.status==='authorized'&&authorization.expiresAt>Date.now()&&localPerson?.permissions['orders.write'])

  async function saveSalesCache(update:Partial<SalesSnapshot>) {
    if(!business)return
    const current=salesCache??await salesStorage.readSnapshot(business.id)??{
      businessId:business.id,cash,products,accounts,paidAccounts,items:{},accountIds:{},paymentIds:{},receipts:{},
    }
    const next={...current,...update,businessId:business.id}
    await salesStorage.writeSnapshot(next)
    setSalesCache(next)
  }

  async function queueSalesOperation(kind:SalesOperation['kind'],payload:SalesOperation['payload']) {
    if(!business||!actorId)return null
    const operationId=crypto.randomUUID()
    await salesStorage.enqueue({operationId,businessId:business.id,deviceId:device,actorId,kind,payload,createdAt:new Date().toISOString(),status:'pending'})
    setPendingSalesCount((count)=>count+1)
    return operationId
  }
  const decimalSeparator=business ? new Intl.NumberFormat(business.locale).formatToParts(1.1).find((part)=>part.type==='decimal')?.value??',' : ','
  const total=useMemo(()=>items.reduce((sum,item)=>sum+BigInt(item.line_total_minor_units),0n),[items])
  const totalLabel=business ? formatMinorUnits(total,business.currency,business.locale) : ''
  const exactPaymentInput=business ? minorUnitsInput(total,currencyScale(business.currency,business.locale),decimalSeparator) : ''

  const reload=useCallback(async(businessId:string,currentDeviceId?:string,currentActorId?:string|null) => {
    if(!client)return
    const [cashResult,accountResult,productResult,paidResult]=await Promise.all([
      client.rpc('get_open_business_cash',{p_business_id:businessId}),
      client.rpc('list_business_accounts',{p_business_id:businessId}),
      client.from('business_products').select('id,name,price_minor_units,sale_mode').eq('business_id',businessId).eq('active',true).order('name'),
      client.rpc('list_business_paid_accounts',{p_business_id:businessId}),
    ])
    if(cashResult.error)throw cashResult.error
    if(accountResult.error)throw accountResult.error
    if(productResult.error)throw productResult.error
    if(paidResult.error)throw paidResult.error
    setCash(cashResult.data[0]??null);setAccounts(accountResult.data as Account[]);setProducts(productResult.data as Product[])
    const summaryResult=currentDeviceId&&currentActorId?await client.rpc('get_business_cash_summary',{p_business_id:businessId,p_device_id:currentDeviceId,p_actor_id:currentActorId}):null
    if(summaryResult?.error)throw summaryResult.error
    setCashSummary(summaryResult?.data as unknown as CashSummary|null??null)
    setPaidAccounts(paidResult.data as PaidAccount[])
    const accountItems=await Promise.all((accountResult.data as Account[]).map(async(account)=>{
      const result=await client.rpc('list_business_account_items',{p_account_id:account.id})
      if(result.error)throw result.error
      return [account.id,result.data as Line[]] as const
    }))
    const existingSnapshot=await salesStorage.readSnapshot(businessId)
    const snapshot:SalesSnapshot={businessId,cash:cashResult.data[0]??null,accounts:accountResult.data as Account[],products:productResult.data as Product[],paidAccounts:paidResult.data as PaidAccount[],items:{...(existingSnapshot?.items??{}),...Object.fromEntries(accountItems)},accountIds:{...(existingSnapshot?.accountIds??{}),...Object.fromEntries((accountResult.data as Account[]).map((account)=>[account.id,account.id]))},paymentIds:{...(existingSnapshot?.paymentIds??{})},receipts:{...(existingSnapshot?.receipts??{})}}
    await salesStorage.writeSnapshot(snapshot)
    setSalesCache(snapshot)
    setPendingSalesCount((await salesStorage.pending(businessId)).length)
    setAccountId((current)=>current&&!accountResult.data.some((item)=>item.id===current)?'':current)
  },[])

  const loadOfflineSales=useCallback(async() => {
    const current=(await readLocalAuthorizations()).find((item)=>item.deviceId===device)
    if(!current)return
    const businessSnapshot=current.snapshot.business as Business|undefined
    if(!businessSnapshot)return
    const cached=await salesStorage.readSnapshot(current.businessId)
    const preparedSnapshot=current.snapshot as {openCash?:CashRegister|null;catalog?:Product[];openAccounts?:Array<Account&{items?:Line[]}>}
    const snapshot:SalesSnapshot=cached??{
      businessId:current.businessId,cash:preparedSnapshot.openCash??null,products:preparedSnapshot.catalog??[],
      accounts:preparedSnapshot.openAccounts??[],paidAccounts:[],items:Object.fromEntries((preparedSnapshot.openAccounts??[]).map((account)=>[account.id,account.items??[]])),accountIds:Object.fromEntries((preparedSnapshot.openAccounts??[]).map((account)=>[account.id,account.id])),paymentIds:{},receipts:{},
    }
    setBusiness(businessSnapshot);setAuthorization(current);setCash(snapshot.cash as CashRegister|null);setAccounts(snapshot.accounts);setProducts(snapshot.products);setPaidAccounts(snapshot.paidAccounts);setSalesCache(snapshot)
    setPendingSalesCount((await salesStorage.pending(current.businessId)).length)
    const localReceipt=Object.entries(snapshot.receipts??{}).sort(([,a],[,b])=>b.paidAt.localeCompare(a.paidAt))[0]
    if(localReceipt){setReceipt(localReceipt[1]);setReceiptAccountId(localReceipt[0])}
    setNotice('Sin conexión. Los cambios nuevos quedarán pendientes en este celular.')
  },[device])

  useEffect(()=>{
    if(!client)return
    let alive=true
    void client.auth.getSession().then(async({data})=>{
      if(!alive)return
      setSession(data.session)
      if(!data.session){await loadOfflineSales();return}
      const membership=await client.from('business_members').select('business_id').eq('user_id',data.session.user.id).limit(1).maybeSingle()
      if(membership.error)throw membership.error
      if(!membership.data){await loadOfflineSales();return}
      const profile=await client.from('test_businesses').select('id,name,currency,locale,enabled_modules,cash_entry_mode,counter_payment_timing,takeout_payment_timing,refund_mode').eq('id',membership.data.business_id).single()
      if(profile.error)throw profile.error
      const authorizations=await readLocalAuthorizations()
      const current=authorizations.find((item)=>item.businessId===profile.data.id&&item.deviceId===device)??null
      const [devicesResult]=await Promise.all([
        client.rpc('list_cash_participant_devices',{p_business_id:profile.data.id}),
        reload(profile.data.id,device,current?getLocalActiveUser(current.businessId)??null:null),
      ])
      if(devicesResult.error)throw devicesResult.error
      if(alive){setBusiness(profile.data);setAuthorization(current);setParticipantDevices(devicesResult.data as ParticipantDevice[]);setParticipatingDeviceIds(devicesResult.data.map((item)=>item.device_id))}
    }).catch((cause:unknown)=>{if(alive)void loadOfflineSales().catch(()=>setError(errorOf(cause)))})
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,next)=>setSession(next))
    return()=>{alive=false;subscription.unsubscribe()}
  },[device,loadOfflineSales,reload])

  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine)
    window.addEventListener('online',update);window.addEventListener('offline',update)
    return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)}
  },[])

  async function syncSales() {
    if(!client||!business||!authorization||!actorId||!isOnline||!session){setError('La sincronización manual necesita conexión y una sesión válida.');return}
    setWorking(true);setError('')
    const pending=await salesStorage.pending(business.id)
    const snapshot=await salesStorage.readSnapshot(business.id)
    let nextSnapshot=snapshot
    try{
      for(const operation of pending){
        const payload=operation.payload
        const accountId=String(payload.localAccountId??'')
        let failure:Error|null=null
        if(operation.kind==='cash_movement'){
          const {error}=await client.rpc('create_business_cash_movement',{p_operation_id:operation.operationId,p_business_id:business.id,p_register_id:String(payload.registerId),p_device_id:operation.deviceId,p_actor_id:operation.actorId,p_direction:String(payload.direction),p_amount:String(payload.amount),p_reason:String(payload.reason),p_recorded_at:operation.createdAt})
          if(error)failure=error
        }else if(operation.kind==='account'){
          const linked=payload.linkedFrom?nextSnapshot?.paidAccounts.find((item)=>item.id===String(payload.linkedFrom)||item.serverId===String(payload.linkedFrom)):null
          const {data,error}=await client.rpc('create_business_account',{p_operation_id:operation.operationId,p_business_id:business.id,p_device_id:operation.deviceId,p_actor_id:operation.actorId,p_name:String(payload.name),p_service_mode:String(payload.serviceMode),p_linked_from:linked?.serverId??(payload.linkedFrom?String(payload.linkedFrom):null)})
          if(error)failure=error
           else if(nextSnapshot){nextSnapshot={...nextSnapshot,accounts:nextSnapshot.accounts.map((account)=>account.id===accountId?{...account,serverId:data.id}:account),accountIds:{...nextSnapshot.accountIds,[accountId]:data.id},paidAccounts:nextSnapshot.paidAccounts.map((account)=>account.id===accountId?{...account,serverId:data.id}:account)};await salesStorage.writeSnapshot(nextSnapshot)}
        }else{
          const account=nextSnapshot?.accounts.find((candidate)=>candidate.id===accountId)??nextSnapshot?.paidAccounts.find((candidate)=>candidate.id===accountId)
          const serverAccountId=account?.serverId??nextSnapshot?.accountIds?.[accountId]
          if(!serverAccountId)failure=new Error('La cuenta anterior aún no está sincronizada.')
          else if(operation.kind==='item'){
            const {data,error}=await client.rpc('add_business_account_item',{p_operation_id:operation.operationId,p_business_id:business.id,p_device_id:operation.deviceId,p_actor_id:operation.actorId,p_account_id:serverAccountId,p_product_id:String(payload.productId),p_quantity:payload.quantity===null?null:Number(payload.quantity),p_amount:payload.amount===null?null:String(payload.amount),p_delivered:Boolean(payload.delivered)})
            if(error)failure=error
            else if(nextSnapshot){nextSnapshot={...nextSnapshot,items:{...nextSnapshot.items,[accountId]:(nextSnapshot.items[accountId]??[]).map((item)=>item.id===operation.operationId?{...item,serverId:data.id}:item)}};await salesStorage.writeSnapshot(nextSnapshot)}
          }else if(operation.kind==='delivery'){
            const item=nextSnapshot?.items[accountId]?.find((candidate)=>candidate.id===String(payload.localItemId))
            if(!item?.serverId)failure=new Error('El producto anterior aún no está sincronizado.')
            else{const {error}=await client.rpc('mark_business_item_delivered',{p_operation_id:operation.operationId,p_business_id:business.id,p_device_id:operation.deviceId,p_actor_id:operation.actorId,p_item_id:item.serverId});if(error)failure=error}
          }else if(operation.kind==='cancel'){
             const {error}=await client.rpc('cancel_empty_business_account',{p_operation_id:operation.operationId,p_business_id:business.id,p_device_id:operation.deviceId,p_actor_id:operation.actorId,p_account_id:serverAccountId,p_reason:String(payload.reason)})
            if(error)failure=error
          }else if(operation.kind==='refund'){
            const paymentId=nextSnapshot?.paymentIds?.[accountId]
            if(!paymentId)failure=new Error('El cobro original aún no está sincronizado.')
            else{
              const localItemId=payload.localItemId?String(payload.localItemId):null
              const item=localItemId?Object.values(nextSnapshot?.items??{}).flat().find((candidate)=>candidate.id===localItemId||candidate.serverId===localItemId):null
              if(localItemId&&!item?.serverId)failure=new Error('El producto original aún no está sincronizado.')
              else{
                const {error}=await client.rpc('create_business_refund',{p_operation_id:operation.operationId,p_business_id:business.id,p_device_id:operation.deviceId,p_actor_id:operation.actorId,p_payment_id:paymentId,p_item_id:item?.serverId??null,p_quantity:payload.quantity===null?null:Number(payload.quantity),p_reason:String(payload.reason),p_recorded_at:operation.createdAt})
                if(error)failure=error
                else{const {data:receiptData,error:receiptError}=await client.rpc('get_business_receipt',{p_account_id:serverAccountId});if(receiptError)failure=receiptError;else if(nextSnapshot){const parsed=receiptData as unknown as Receipt;nextSnapshot={...nextSnapshot,receipts:{...nextSnapshot.receipts,[accountId]:{...parsed,syncStatus:'sent'}}};await salesStorage.writeSnapshot(nextSnapshot);setReceipt({...parsed,syncStatus:'sent'})}}
              }
            }
          }else if(operation.kind==='correction'){
            const paymentId=nextSnapshot?.paymentIds?.[accountId]
            if(!paymentId)failure=new Error('El cobro original aún no está sincronizado.')
            else{
              const {error}=await client.rpc('correct_business_payment',{p_operation_id:operation.operationId,p_business_id:business.id,p_device_id:operation.deviceId,p_actor_id:operation.actorId,p_payment_id:paymentId,p_received:String(payload.received),p_reason:String(payload.reason),p_recorded_at:operation.createdAt})
              if(error)failure=error
              else{const {data:receiptData,error:receiptError}=await client.rpc('get_business_receipt',{p_account_id:serverAccountId});if(receiptError)failure=receiptError;else if(nextSnapshot){const parsed=receiptData as unknown as Receipt;nextSnapshot={...nextSnapshot,receipts:{...nextSnapshot.receipts,[accountId]:{...parsed,syncStatus:'sent'}}};await salesStorage.writeSnapshot(nextSnapshot);setReceipt({...parsed,syncStatus:'sent'})}}
            }
          }else if(operation.kind==='cancel_item'){
            const localItemId=String(payload.localItemId)
            const item=Object.values(nextSnapshot?.items??{}).flat().find((candidate)=>candidate.id===localItemId||candidate.serverId===localItemId)
            if(!item?.serverId)failure=new Error('El producto pagado aún no está sincronizado.')
            else{
              const {error}=await client.rpc('cancel_paid_business_item',{p_operation_id:operation.operationId,p_business_id:business.id,p_device_id:operation.deviceId,p_actor_id:operation.actorId,p_item_id:item.serverId,p_reason:String(payload.reason),p_recorded_at:operation.createdAt})
              if(error)failure=error
              else{const {data:receiptData,error:receiptError}=await client.rpc('get_business_receipt',{p_account_id:serverAccountId});if(receiptError)failure=receiptError;else if(nextSnapshot){const parsed=receiptData as unknown as Receipt;nextSnapshot={...nextSnapshot,receipts:{...nextSnapshot.receipts,[accountId]:{...parsed,syncStatus:'sent'}}};await salesStorage.writeSnapshot(nextSnapshot);setReceipt({...parsed,syncStatus:'sent'})}}
            }
          }else{
            const {data:paymentData,error}=await client.rpc('pay_business_account',{p_operation_id:operation.operationId,p_business_id:business.id,p_device_id:operation.deviceId,p_actor_id:operation.actorId,p_account_id:serverAccountId,p_received:String(payload.received),p_recorded_at:operation.createdAt})
            if(error)failure=error
            else{
              const {data:receiptData,error:receiptError}=await client.rpc('get_business_receipt',{p_account_id:serverAccountId})
              if(receiptError)failure=receiptError
              else if(nextSnapshot&&account){const parsed=receiptData as unknown as Receipt;const paid=nextSnapshot.paidAccounts.filter((item)=>item.id!==accountId);nextSnapshot={...nextSnapshot,paidAccounts:[{id:accountId,serverId:serverAccountId,name:account.name,paid_at:parsed.paidAt},...paid],paymentIds:{...nextSnapshot.paymentIds,[accountId]:paymentData.id},receipts:{...nextSnapshot.receipts,[accountId]:{...parsed,syncStatus:'sent'}}};await salesStorage.writeSnapshot(nextSnapshot);setReceipt({...parsed,syncStatus:'sent'});setReceiptAccountId(serverAccountId)}
            }
          }
        }
        if(failure){await salesStorage.updateOperation(operation.operationId,{status:'failed',error:failure.message});throw failure}
        await salesStorage.updateOperation(operation.operationId,{status:'sent',error:undefined})
      }
      await reload(business.id,device,actorId)
      setNotice('Sincronización manual terminada. Las operaciones enviadas conservan sus identificadores para reintentos seguros.')
    }catch(cause){setError(`Sincronización detenida: ${errorOf(cause)}`)}
    setPendingSalesCount((await salesStorage.pending(business.id)).length)
    setWorking(false)
  }

  useEffect(()=>{
    if(!client||!business||!accountId||!isOnline||!selectedAccount?.serverId)return
    void (async()=>{
      const {data,error:loadError}=await client.rpc('list_business_account_items',{p_account_id:accountId})
      if(loadError)throw loadError
      setItems(data as Line[])
    })().catch((cause:unknown)=>setError(errorOf(cause)))
  },[business,accountId,isOnline,selectedAccount?.serverId])

  async function openCash(event:FormEvent) {
    event.preventDefault()
    if(!client||!business||!authorization||!actorId){setError('Inicia una sesión local autorizada para abrir la caja.');return}
    const minor=parseMinorUnits(openingAmount,currencyScale(business.currency,business.locale),decimalSeparator)
    if(minor===null||minor<0n){setError('Escribe un fondo inicial válido.');return}
    setWorking(true);setError('')
    const {data,error:openError}=await client.rpc('open_business_cash',{
      p_operation_id:crypto.randomUUID(),p_business_id:business.id,p_device_id:device,p_actor_id:actorId,
      p_opening_amount:minor.toString(),p_participating_device_ids:participatingDeviceIds,
    })
    if(openError)setError(openError.message)
    else{
      setCash(data as CashRegister)
      await saveSalesCache({cash:data as CashRegister})
      try{const updated=await refreshDeviceAuthorization(client,authorization);if(updated){setAuthorization(updated);await reload(business.id,device,actorId)}}
      catch(cause){setError(`La caja abrió, pero no se pudo actualizar la copia offline: ${errorOf(cause)}`)}
      setNotice('Caja abierta para los celulares seleccionados. Cada uno sincroniza antes de operar sin conexión.')
    }
    setWorking(false)
  }

  async function recordCashMovement(event:FormEvent) {
    event.preventDefault()
    if(!client||!business||!cash||!actorId){setError('Necesitas una caja abierta y una sesión local autorizada.');return}
    const participant=cashSummary?.participants.find((item)=>item.device_id===device)
    if(!participant||participant.finished_at){setError('Este celular ya terminó su participación en la caja.');return}
    const amountMinor=parseMinorUnits(movementAmount,currencyScale(business.currency,business.locale),decimalSeparator)
    if(amountMinor===null||amountMinor<=0n||!movementReason.trim()){setError('Escribe un importe positivo y un concepto.');return}
    setWorking(true);setError('')
    const recordedAt=new Date().toISOString()
    if(!isOnline){
      if(!offlineAllowed()||!localPerson?.permissions['cash.collect']){setError('Este celular no tiene permiso vigente para registrar movimientos.');setWorking(false);return}
      await salesStorage.enqueue({operationId:crypto.randomUUID(),businessId:business.id,deviceId:device,actorId,kind:'cash_movement',payload:{registerId:cash.id,direction:movementDirection,amount:amountMinor.toString(),reason:movementReason.trim()},createdAt:recordedAt,status:'pending'})
      setPendingSalesCount((count)=>count+1);setNotice('Movimiento guardado en este celular; el total visible queda parcial hasta sincronizar.')
    }else{
      const {error}=await client.rpc('create_business_cash_movement',{p_operation_id:crypto.randomUUID(),p_business_id:business.id,p_register_id:cash.id,p_device_id:device,p_actor_id:actorId,p_direction:movementDirection,p_amount:amountMinor.toString(),p_reason:movementReason.trim(),p_recorded_at:recordedAt})
      if(error)setError(error.message)
      else{setNotice('Movimiento de caja registrado.');await reload(business.id,device,actorId)}
    }
    setMovementAmount('');setMovementReason('');setWorking(false)
  }

  async function finishCashParticipation() {
    if(!client||!business||!cash||!actorId||!isOnline){setError('Sincroniza este celular con conexión antes de terminar su participación.');return}
    const pending=await salesStorage.pending(business.id)
    if(pending.length){setError(`Sincroniza sus ${pending.length} operaciones antes de terminar este celular.`);return}
    setWorking(true);setError('')
    const {error}=await client.rpc('finish_business_cash_participation',{p_register_id:cash.id,p_device_id:device,p_actor_id:actorId})
    if(error)setError(error.message)
    else{await reload(business.id,device,actorId);setNotice('Este celular terminó y sincronizó sus movimientos de caja.')}
    setWorking(false)
  }

  async function closeCash(event:FormEvent) {
    event.preventDefault()
    if(!client||!business||!cash||!actorId||!localPerson?.permissions['cash.open']){setError('Necesitas permiso para cerrar la caja.');return}
    const count=parseMinorUnits(countedAmount,currencyScale(business.currency,business.locale),decimalSeparator)
    if(count===null||count<0n){setError('Escribe el efectivo contado.');return}
    const participants=cashSummary?.participants??[]
    if(pendingSalesCount||participants.some((participant)=>!participant.finished_at)||cashSummary?.time_review_pending){setError('La caja sigue parcial: sincroniza y termina todos los celulares y resuelve las horas dudosas.');return}
    setWorking(true);setError('')
    const {data,error}=await client.rpc('close_business_cash',{p_operation_id:crypto.randomUUID(),p_business_id:business.id,p_device_id:device,p_actor_id:actorId,p_counted_amount:count.toString()})
    if(error)setError(error.message)
    else{
      await reload(business.id,device,actorId)
      setCountedAmount('')
      setNotice(`Caja cerrada. Diferencia: ${formatMinorUnits(BigInt(data.difference_minor_units??'0'),business.currency,business.locale)}. Las cuentas abiertas continúan en el siguiente turno.`)
    }
    setWorking(false)
  }

  async function createAccount(event:FormEvent) {
    event.preventDefault();if(!client||!business||!actorId)return
    if(!isOnline){
      if(!offlineAllowed()||!cash){setError('Este celular no tiene una sesión vigente con permiso para vender en la caja preparada.');return}
      setWorking(true);setError('')
      const id=crypto.randomUUID()
      const account:Account={id,name:accountName.trim(),service_mode:serviceMode,cash_entry_mode_at_open:business.cash_entry_mode,payment_timing_at_open:serviceMode==='counter'?business.counter_payment_timing:business.takeout_payment_timing,status:'open',created_at:new Date().toISOString()}
      try{
        const operationId=await queueSalesOperation('account',{localAccountId:id,name:account.name,serviceMode,linkedFrom})
        if(!operationId)throw new Error('No se pudo guardar la venta en este celular.')
        const nextAccounts=[...accounts,account]
        setAccounts(nextAccounts);setAccountId(id);setItems([]);setReceived('');setReceipt(null);setReceiptAccountId('');setLinkedFrom(null);setLineServiceStatus(account.payment_timing_at_open==='before_service'?'pending':'delivered')
        await saveSalesCache({accounts:nextAccounts,items:{...(salesCache?.items??{}),[id]:[]}})
        setNotice('Cuenta guardada en este celular. Pendiente de sincronizar.')
      }catch(cause){setError(errorOf(cause))}
      setWorking(false);return
    }
    setWorking(true);setError('')
    const {data,error:createError}=await client.rpc('create_business_account',{
      p_operation_id:crypto.randomUUID(),p_business_id:business.id,p_device_id:device,p_actor_id:actorId,
      p_name:accountName.trim(),p_service_mode:serviceMode,p_linked_from:linkedFrom,
    })
    if(createError)setError(createError.message)
    else{const opened=data as Account;setAccounts((current)=>[...current,opened]);setAccountId(data.id);setItems([]);setReceived('');setReceipt(null);setReceiptAccountId('');setLinkedFrom(null);setLineServiceStatus(opened.payment_timing_at_open==='before_service'?'pending':'delivered');await saveSalesCache({accounts:[...accounts,opened],items:{...(salesCache?.items??{}),[opened.id]:[]}});setNotice('Cuenta abierta.')}
    setWorking(false)
  }

  async function cancelEmptyAccount() {
    if(!client||!business||!actorId||!accountId)return
    if(!isOnline){
      if(!offlineAllowed()){setError('Este celular no tiene una sesión vigente para cancelar cuentas.');return}
      setWorking(true);setError('')
      try{
        const operationId=await queueSalesOperation('cancel',{localAccountId:accountId,reason:cancelReason.trim()})
        if(!operationId)throw new Error('No se pudo guardar la cancelación en este celular.')
        const nextAccounts=accounts.filter((account)=>account.id!==accountId)
        setAccounts(nextAccounts);setAccountId('');setItems([]);setCancelReason('')
        await saveSalesCache({accounts:nextAccounts})
        setNotice('Cancelación sin cobro guardada en este celular. Pendiente de sincronizar.')
      }catch(cause){setError(errorOf(cause))}
      setWorking(false);return
    }
    setWorking(true);setError('')
    const {error:cancelError}=await client.rpc('cancel_empty_business_account',{
      p_operation_id:crypto.randomUUID(),p_business_id:business.id,p_device_id:device,p_actor_id:actorId,
      p_account_id:accountId,p_reason:cancelReason.trim(),
    })
    if(cancelError)setError(cancelError.message)
    else{setAccounts((current)=>current.filter((account)=>account.id!==accountId));setAccountId('');setItems([]);setCancelReason('');setNotice('Cuenta cancelada sin cobro. Saldo: 0.')}
    setWorking(false)
  }

  async function addItem(event:FormEvent) {
    event.preventDefault();if(!client||!business||!actorId||!accountId||!selected||selectedAccount?.status==='paid')return
    let productQuantity:number|null=null;let amountMinor:string|null=null
    if(selected.sale_mode==='quantity'){
      productQuantity=Number(quantity)
      if(!Number.isSafeInteger(productQuantity)||productQuantity<1){setError('Escribe una cantidad entera mayor que cero.');return}
    }else{
      const value=parseMinorUnits(amount,currencyScale(business.currency,business.locale),decimalSeparator)
      if(value===null||value<=0n){setError('Escribe un importe válido.');return}
      amountMinor=value.toString()
    }
    if(paymentTiming==='before_service'&&lineServiceStatus==='delivered'){setError('En este flujo primero se cobra y después se entrega.');return}
    if(!isOnline){
      if(!offlineAllowed()){setError('Este celular no tiene una sesión vigente con permiso para registrar productos.');return}
      setWorking(true);setError('')
      try{
        const operationId=await queueSalesOperation('item',{localAccountId:accountId,productId:selected.id,quantity:productQuantity,amount:amountMinor,delivered:lineServiceStatus==='delivered'})
        if(!operationId)throw new Error('No se pudo guardar el producto en este celular.')
        const lineTotal=selected.sale_mode==='amount'?BigInt(amountMinor!):BigInt(selected.price_minor_units)*BigInt(productQuantity!)
        const item:Line={id:operationId,product_name:selected.name,sale_mode:selected.sale_mode,quantity:productQuantity,line_total_minor_units:lineTotal.toString(),service_status:lineServiceStatus}
        const nextItems=[...items,item]
        setItems(nextItems);setAmount('');setQuantity('1')
        await saveSalesCache({items:{...(salesCache?.items??{}),[accountId]:nextItems}})
        setNotice('Producto guardado en este celular. Pendiente de sincronizar.')
      }catch(cause){setError(errorOf(cause))}
      setWorking(false);return
    }
    setWorking(true);setError('')
    const {error:addError}=await client.rpc('add_business_account_item',{
      p_operation_id:crypto.randomUUID(),p_business_id:business.id,p_device_id:device,p_actor_id:actorId,
      p_account_id:accountId,p_product_id:selected.id,p_quantity:productQuantity,p_amount:amountMinor,p_delivered:lineServiceStatus==='delivered',
    })
    if(addError)setError(addError.message)
    else{
      const {data,error:itemsError}=await client.rpc('list_business_account_items',{p_account_id:accountId})
      if(itemsError)setError(itemsError.message);else{setItems(data as Line[]);await saveSalesCache({items:{...(salesCache?.items??{}),[accountId]:data as Line[]}})}
      setAmount('');setQuantity('1')
    }
    setWorking(false)
  }

  async function markDelivered(item:Line) {
    if(!client||!business||!actorId)return
    if(paymentTiming==='before_service'&&selectedAccount?.status!=='paid'){setError('Cobra la cuenta antes de entregar los productos.');return}
    if(!isOnline){
      if(!offlineAllowed()){setError('Este celular no tiene una sesión vigente para registrar entregas.');return}
      setWorking(true);setError('')
      try{
        const operationId=await queueSalesOperation('delivery',{localAccountId:accountId,localItemId:item.id})
        if(!operationId)throw new Error('No se pudo guardar la entrega en este celular.')
        const nextItems=items.map((line)=>line.id===item.id?{...line,service_status:'delivered'}:line)
        const nextAccounts=selectedAccount?.status==='paid'&&!nextItems.some((line)=>line.service_status==='pending')?accounts.filter((account)=>account.id!==accountId):accounts
        setItems(nextItems);setAccounts(nextAccounts);if(nextAccounts.length!==accounts.length){setAccountId('');setItems([])}await saveSalesCache({accounts:nextAccounts,items:{...(salesCache?.items??{}),[accountId]:nextItems}})
        setNotice('Entrega guardada en este celular. Pendiente de sincronizar.')
      }catch(cause){setError(errorOf(cause))}
      setWorking(false);return
    }
    setWorking(true);setError('')
    const {data,error:deliveryError}=await client.rpc('mark_business_item_delivered',{
      p_operation_id:crypto.randomUUID(),p_business_id:business.id,p_device_id:device,p_actor_id:actorId,p_item_id:item.id,
    })
    if(deliveryError)setError(deliveryError.message)
    else{const nextItems=items.map((line)=>line.id===item.id?data as Line:line);const nextAccounts=selectedAccount?.status==='paid'&&!nextItems.some((line)=>line.service_status==='pending')?accounts.filter((account)=>account.id!==accountId):accounts;setItems(nextItems);setAccounts(nextAccounts);if(nextAccounts.length!==accounts.length){setAccountId('');setItems([])}await saveSalesCache({accounts:nextAccounts,items:{...(salesCache?.items??{}),[accountId]:nextItems}})}
    setWorking(false)
  }

  function cachedReceiptKey(snapshot:SalesSnapshot,id:string) {
    return Object.entries(snapshot.receipts??{}).find(([key,candidate])=>key===id||candidate.account.id===id||snapshot.accountIds?.[key]===id)?.[0]
  }

  async function loadReceipt(id:string) {
    if(!client)return
    if(!isOnline){
      const snapshot=await salesStorage.readSnapshot(business?.id??'')
      const key=snapshot&&cachedReceiptKey(snapshot,id)
      if(snapshot&&key){setReceipt(snapshot.receipts[key] as Receipt);setReceiptAccountId(id);return}
      setError('Este celular no tiene una copia local de ese cobro. Sin conexión no se puede validar el reembolso.');return
    }
    const {data,error:receiptError}=await client.rpc('get_business_receipt',{p_account_id:id})
    if(receiptError)setError(receiptError.message)
    else{const parsed=data as unknown as Receipt;setReceipt(parsed);setReceiptAccountId(id);await saveSalesCache({receipts:{...(salesCache?.receipts??{}),[id]:parsed},paymentIds:{...(salesCache?.paymentIds??{}),[id]:parsed.payment.id}})}
  }

  async function submitRefund(event:FormEvent) {
    event.preventDefault()
    if(!client||!business||!authorization||!actorId||!receipt||business.refund_mode==='disabled')return
    const snapshot=await salesStorage.readSnapshot(business.id)
    const cacheKey=snapshot&&cachedReceiptKey(snapshot,receiptAccountId)
    if(!cacheKey||!snapshot){setError('Este celular no tiene una copia local del cobro original.');return}
    const operationId=crypto.randomUUID()
    const recordedAt=new Date().toISOString()
    const refundItem=refundItemId?receipt.items.find((item)=>item.id===refundItemId):null
    const quantity=refundItem?.sale_mode==='quantity'?Number(refundQuantity):null
    if(refundItem?.sale_mode==='quantity'&&(!Number.isSafeInteger(quantity)||quantity!<1)){setError('Indica una cantidad válida.');return}
    setWorking(true);setError('')
    if(!isOnline){
      if(!offlineAllowed()||!localPerson?.permissions['cash.collect']){setError('Este celular no tiene permiso vigente para reembolsar.');setWorking(false);return}
      await salesStorage.enqueue({operationId,businessId:business.id,deviceId:device,actorId,kind:'refund',payload:{localAccountId:cacheKey,localItemId:refundItem?.id??null,quantity,reason:refundReason.trim()},createdAt:recordedAt,status:'pending'})
      setPendingSalesCount((count)=>count+1);setNotice('Reembolso guardado localmente. Puede que otro celular ya haya reembolsado el cobro; se comprobará al sincronizar.')
      setRefundReason('');setRefundItemId('');setWorking(false);return
    }
    const paymentId=snapshot.paymentIds?.[cacheKey]??(receipt.payment.id===cacheKey?undefined:receipt.payment.id)
    if(!paymentId){setError('El cobro original aún no está sincronizado; sincroniza antes de reembolsar.');setWorking(false);return}
    const serverItemId=refundItem?(Object.values(snapshot.items).flat().find((item)=>item.id===refundItem.id||item.serverId===refundItem.id)?.serverId??refundItem.id):null
    const {error}=await client.rpc('create_business_refund',{p_operation_id:operationId,p_business_id:business.id,p_device_id:device,p_actor_id:actorId,p_payment_id:paymentId,p_item_id:serverItemId,p_quantity:quantity,p_reason:refundReason.trim(),p_recorded_at:recordedAt})
    if(error)setError(error.message)
    else{setNotice('Reembolso registrado en la caja abierta y vinculado al cobro original.');setRefundReason('');setRefundItemId('');await loadReceipt(receiptAccountId)}
    setWorking(false)
  }

  async function submitCorrection(event:FormEvent) {
    event.preventDefault()
    if(!client||!business||!authorization||!actorId||!receipt)return
    const snapshot=await salesStorage.readSnapshot(business.id)
    const cacheKey=snapshot&&cachedReceiptKey(snapshot,receiptAccountId)
    if(!cacheKey||!snapshot){setError('Este celular no tiene una copia local del cobro original.');return}
    const receivedMinor=parseMinorUnits(correctionReceived,currencyScale(business.currency,business.locale),decimalSeparator)
    if(receivedMinor===null||receivedMinor<BigInt(receipt.payment.total_minor_units)||!correctionReason.trim()){setError('El efectivo corregido debe cubrir el total e incluir un motivo.');return}
    const operationId=crypto.randomUUID();const recordedAt=new Date().toISOString();setWorking(true);setError('')
    if(!isOnline){
      if(!offlineAllowed()||!localPerson?.permissions['cash.collect']){setError('Este celular no tiene permiso vigente para corregir cobros.');setWorking(false);return}
      await salesStorage.enqueue({operationId,businessId:business.id,deviceId:device,actorId,kind:'correction',payload:{localAccountId:cacheKey,received:receivedMinor.toString(),reason:correctionReason.trim()},createdAt:recordedAt,status:'pending'})
      setPendingSalesCount((count)=>count+1);setNotice('Corrección guardada localmente sin registrar salida de efectivo. Se comprobará al sincronizar.')
    }else{
      const paymentId=snapshot.paymentIds?.[cacheKey]??receipt.payment.id
      const {error}=await client.rpc('correct_business_payment',{p_operation_id:operationId,p_business_id:business.id,p_device_id:device,p_actor_id:actorId,p_payment_id:paymentId,p_received:receivedMinor.toString(),p_reason:correctionReason.trim(),p_recorded_at:recordedAt})
      if(error)setError(error.message)
      else{setNotice('Corrección registrada sin cambiar el efectivo de caja.');await loadReceipt(receiptAccountId)}
    }
    setCorrectionReceived('');setCorrectionReason('');setWorking(false)
  }

  async function submitItemCancellation(event:FormEvent) {
    event.preventDefault()
    if(!client||!business||!authorization||!actorId||!receipt||!cancelItemId)return
    const item=receipt.items.find((line)=>line.id===cancelItemId)
    if(!item){setError('Selecciona el producto pagado que se va a cancelar.');return}
    const refunded=(receipt.refundItems??[]).filter((refund)=>refund.item_id===item.id).reduce((sum,refund)=>sum+BigInt(refund.amount_minor_units),0n)
    if(business.refund_mode==='disabled'){setError('Los reembolsos están deshabilitados. Pide a una persona autorizada que habilite la opción antes de cancelar el producto.');return}
    if(refunded<BigInt(item.line_total_minor_units)){setError('Reembolsa el producto completo según la configuración antes de cancelarlo.');return}
    const snapshot=await salesStorage.readSnapshot(business.id)
    const cacheKey=snapshot&&cachedReceiptKey(snapshot,receiptAccountId)
    if(!cacheKey||!snapshot){setError('Este celular no tiene una copia local del cobro original.');return}
    const operationId=crypto.randomUUID();const recordedAt=new Date().toISOString();setWorking(true);setError('')
    if(!isOnline){
      if(!offlineAllowed()||!localPerson?.permissions['cash.collect']){setError('Este celular no tiene permiso vigente para cancelar productos cobrados.');setWorking(false);return}
      await salesStorage.enqueue({operationId,businessId:business.id,deviceId:device,actorId,kind:'cancel_item',payload:{localAccountId:cacheKey,localItemId:item.id,reason:cancelItemReason.trim()},createdAt:recordedAt,status:'pending'})
      setPendingSalesCount((count)=>count+1);setNotice('Cancelación guardada localmente y vinculada al reembolso. Se comprobará al sincronizar.')
    }else{
      const serverItemId=Object.values(snapshot.items).flat().find((candidate)=>candidate.id===item.id||candidate.serverId===item.id)?.serverId??item.id
      const {error}=await client.rpc('cancel_paid_business_item',{p_operation_id:operationId,p_business_id:business.id,p_device_id:device,p_actor_id:actorId,p_item_id:serverItemId,p_reason:cancelItemReason.trim(),p_recorded_at:recordedAt})
      if(error)setError(error.message)
      else{setNotice('Producto cancelado con vínculo al reembolso.');await loadReceipt(receiptAccountId)}
    }
    setCancelItemId('');setCancelItemReason('');setWorking(false)
  }

  async function pay(event:FormEvent) {
    event.preventDefault();if(!client||!business||!actorId||!accountId)return
    if(paymentTiming==='after_service'&&items.some((item)=>item.service_status==='pending')){setError('Entrega todos los productos antes de cobrar.');return}
    const receivedMinor=cashEntryMode==='exact'?total:parseMinorUnits(received,currencyScale(business.currency,business.locale),decimalSeparator)
    if(receivedMinor===null||receivedMinor<total){setError('El efectivo recibido no cubre el total.');return}
    const recordedAt=new Date().toISOString()
    if(!isOnline){
      if(!offlineAllowed()||!localPerson?.permissions['cash.collect']){setError('Este celular no tiene una sesión vigente con permiso para cobrar.');return}
      setWorking(true);setError('')
      try{
        const operationId=await queueSalesOperation('payment',{localAccountId:accountId,received:receivedMinor.toString()})
        if(!operationId)throw new Error('No se pudo guardar el cobro en este celular.')
        const now=new Date().toISOString()
        const name=selectedAccount?.name??'Cuenta'
        const localReceipt:Receipt={business:{name:business.name,currency:business.currency,locale:business.locale},account:{id:accountId,name},items,payment:{id:operationId,total_minor_units:total.toString(),received_minor_units:receivedMinor.toString(),change_minor_units:(receivedMinor-total).toString(),created_at:now},issuer:localPerson.email,paidAt:now,reissuedAt:now,syncStatus:'pending'}
        const hasPendingItems=items.some((item)=>item.service_status==='pending')
        const nextAccounts=hasPendingItems?accounts.map((account)=>account.id===accountId?{...account,status:'paid' as const}:account):accounts.filter((account)=>account.id!==accountId)
        const nextPaid=[{id:accountId,name,paid_at:now},...paidAccounts]
        setReceipt(localReceipt);setReceiptAccountId(accountId);setPaidAccounts(nextPaid);setAccounts(nextAccounts);if(!hasPendingItems){setAccountId('');setItems([])}setReceived('')
        await saveSalesCache({accounts:nextAccounts,paidAccounts:nextPaid,receipts:{...(salesCache?.receipts??{}),[accountId]:localReceipt}})
        setNotice('Cobro guardado en este celular. Pendiente de sincronizar; el total sigue pagado localmente.')
      }catch(cause){setError(errorOf(cause))}
      setWorking(false);return
    }
    setWorking(true);setError('')
    const {data:paymentData,error:payError}=await client.rpc('pay_business_account',{
      p_operation_id:crypto.randomUUID(),p_business_id:business.id,p_device_id:device,p_actor_id:actorId,
      p_account_id:accountId,p_received:receivedMinor.toString(),p_recorded_at:recordedAt,
    })
    if(payError)setError(payError.message)
    else{
      const {data:receiptData,error:receiptError}=await client.rpc('get_business_receipt',{p_account_id:accountId})
      if(receiptError)setError(receiptError.message)
      else{const parsedReceipt=receiptData as unknown as Receipt;const hasPendingItems=items.some((item)=>item.service_status==='pending');const nextAccounts=hasPendingItems?accounts.map((account)=>account.id===accountId?{...account,status:'paid' as const}:account):accounts.filter((account)=>account.id!==accountId);const nextPaid=[{id:accountId,name:parsedReceipt.account.name,paid_at:parsedReceipt.paidAt},...paidAccounts.filter((account)=>account.id!==accountId)];setReceipt(parsedReceipt);setReceiptAccountId(accountId);setPaidAccounts(nextPaid);setAccounts(nextAccounts);if(!hasPendingItems){setAccountId('');setItems([])}setReceived('');await saveSalesCache({accounts:nextAccounts,paidAccounts:nextPaid,paymentIds:{...(salesCache?.paymentIds??{}),[accountId]:paymentData.id},receipts:{...(salesCache?.receipts??{}),[accountId]:parsedReceipt}});await reload(business.id,device,actorId);setNotice('Cobro registrado en efectivo.')}
    }
    setWorking(false)
  }

  if(!client)return <main className="sales-main"><Alert data-tone="error"><AlertTitle>Backend sin configurar</AlertTitle><AlertDescription>Inicia Supabase local y ejecuta <code>pnpm backend:env</code>.</AlertDescription></Alert></main>
  return <div className="nomos-shell" data-accent={(authorization?.snapshot.business as {accent?:string}|undefined)?.accent??'menta'}><header className="brand-bar"><a href="/configuracion" className="business-brand"><ArrowLeft aria-hidden="true"/> Configuración</a><Badge variant="outline">Ventas</Badge></header><main className="sales-main">
    <header className="business-heading"><div><p className="eyebrow">PEDIDOS / MOSTRADOR Y PARA LLEVAR</p><h1>{business?.name??'Ventas'}</h1><p>Cuenta, productos y efectivo en un solo recorrido.</p></div><span className="business-mark"><ShoppingBag aria-hidden="true"/></span></header>
    {!business&&<section className="business-card"><h2>Inicia sesión para vender</h2><Button onClick={()=>{window.location.href='/turno'}}>Preparar o iniciar sesión local</Button></section>}
    {session&&business&&(!authorization||!actorId)&&<Alert><AlertTitle>Celular sin sesión local</AlertTitle><AlertDescription>Prepara este celular e inicia sesión con PIN antes de vender. <a href="/turno">Ir a preparación del turno</a></AlertDescription></Alert>}
    {business&&authorization&&actorId&&<>
      {!cash&&<section className="business-card"><div className="business-section-title"><div><p className="eyebrow">01 / CAJA</p><h2><Banknote aria-hidden="true"/> Abrir caja del turno</h2></div><Badge variant="outline">Con conexión</Badge></div><form onSubmit={(event)=>void openCash(event)}><FieldGroup><Field><FieldLabel htmlFor="opening-amount">Fondo inicial ({business.currency})</FieldLabel><Input id="opening-amount" inputMode="decimal" value={openingAmount} onChange={(event)=>setOpeningAmount(event.target.value)} required/></Field><fieldset className="sales-participants"><legend>Celulares que participarán en esta caja</legend>{participantDevices.map((participant)=><label key={participant.device_id}><input type="checkbox" checked={participatingDeviceIds.includes(participant.device_id)} onChange={(event)=>setParticipatingDeviceIds((current)=>event.target.checked?[...current,participant.device_id]:current.filter((id)=>id!==participant.device_id))}/><span>{participant.name}</span><small>Autorizado hasta {new Date(participant.expires_at).toLocaleString()}</small></label>)}</fieldset><Button type="button" disabled={working||!participatingDeviceIds.includes(device)} onClick={(event)=>void openCash(event as unknown as FormEvent)}>Abrir caja</Button></FieldGroup></form></section>}
      {cash&&<section className="business-card"><div className="business-section-title"><div><p className="eyebrow">CAJA ABIERTA</p><h2>Fondo {formatMinorUnits(BigInt(cash.opening_amount_minor_units),business.currency,business.locale)}</h2></div><Badge variant={isOnline?'secondary':'outline'}>{isOnline?'Este celular participa':'Sin conexión · cambios locales'}</Badge></div>{pendingSalesCount>0&&<div className="sales-sync"><p>{pendingSalesCount} {pendingSalesCount===1?'operación pendiente':'operaciones pendientes'} de sincronizar</p><Button variant="outline" disabled={working||!isOnline||!session} onClick={()=>void syncSales()}>Sincronizar ahora</Button></div>}</section>}
      {cash&&cashSummary&&<section className="business-card"><div className="business-section-title"><div><p className="eyebrow">EFECTIVO DEL TURNO</p><h2>Esperado {formatMinorUnits(BigInt(cashSummary.expected_amount_minor_units),business.currency,business.locale)}</h2></div><Badge variant={cashSummary.participants.some((participant)=>!participant.finished_at)||pendingSalesCount?'outline':'secondary'}>{cashSummary.participants.some((participant)=>!participant.finished_at)||pendingSalesCount?'Total parcial':'Todos sincronizados'}</Badge></div><p className="small-note">Fondo inicial + cobros netos + entradas − reembolsos y salidas. El efectivo recibido y el cambio no duplican ingresos.</p><ul className="sales-lines">{cashSummary.participants.map((participant)=><li key={participant.device_id}><span>{participant.name??participant.device_id}</span><strong>{participant.finished_at?'Turno terminado':'Aún puede registrar movimientos'}</strong></li>)}{cashSummary.movements.map((movement,index)=><li key={`${movement.created_at}-${index}`}><span>{movement.direction==='in'?'Entrada':'Salida'} · {movement.reason}<small className="small-note">Responsable: {movement.actor} · Celular: {movement.device_id} · Permiso: {movement.permission==='cash.collect'?'Cobrar caja':movement.permission}</small></span><strong>{formatMinorUnits(BigInt(movement.amount_minor_units),business.currency,business.locale)}</strong></li>)}</ul>{cashSummary.time_review_pending&&<p role="status">Hay horas dudosas que deben revisarse antes del cierre.</p>}{cashSummary.participants.some((participant)=>participant.device_id===device&&!participant.finished_at)&&<Button variant="outline" disabled={working||!isOnline||pendingSalesCount>0} onClick={()=>void finishCashParticipation()}>Terminar y sincronizar este celular</Button>}</section>}
      {cash&&cashSummary&&<section className="business-card"><h2>Movimiento de caja</h2><form onSubmit={(event)=>void recordCashMovement(event)}><FieldGroup><Field><FieldLabel htmlFor="movement-direction">Dirección del movimiento</FieldLabel><select id="movement-direction" value={movementDirection} onChange={(event)=>setMovementDirection(event.target.value as 'in'|'out')}><option value="in">Entrada de efectivo</option><option value="out">Retiro de efectivo</option></select></Field><Field><FieldLabel htmlFor="movement-amount">Importe ({business.currency})</FieldLabel><Input id="movement-amount" inputMode="decimal" value={movementAmount} onChange={(event)=>setMovementAmount(event.target.value)} required/></Field><Field><FieldLabel htmlFor="movement-reason">Concepto</FieldLabel><Input id="movement-reason" value={movementReason} onChange={(event)=>setMovementReason(event.target.value)} maxLength={500} required/></Field><Button type="submit" disabled={working||!localPerson?.permissions['cash.collect']||!cashSummary.participants.some((participant)=>participant.device_id===device&&!participant.finished_at)}>Registrar movimiento</Button></FieldGroup></form></section>}
      {cash&&cashSummary&&localPerson?.permissions['cash.open']&&<section className="business-card"><h2>Cerrar turno de caja</h2><p>El cierre completo espera que cada celular termine y sincronice. Las cuentas abiertas continúan en el siguiente turno.</p><form onSubmit={(event)=>void closeCash(event)}><FieldGroup><Field><FieldLabel htmlFor="cash-counted">Efectivo contado ({business.currency})</FieldLabel><Input id="cash-counted" inputMode="decimal" value={countedAmount} onChange={(event)=>setCountedAmount(event.target.value)} required/></Field><Button type="submit" disabled={working||!isOnline||pendingSalesCount>0||cashSummary.participants.some((participant)=>!participant.finished_at)||cashSummary.time_review_pending}>Cerrar caja</Button></FieldGroup></form></section>}
      {cash&&<section className="business-card"><div className="business-section-title"><div><p className="eyebrow">02 / CUENTA</p><h2>Abrir una venta</h2></div></div><form onSubmit={(event)=>void createAccount(event)}><FieldGroup><Field><label className="sales-label" htmlFor="account-name">Nombre de la cuenta</label><input className="sales-input" id="account-name" value={accountName} onChange={(event)=>setAccountName(event.target.value)} maxLength={120} required/></Field><Field><FieldLabel htmlFor="service-mode">Tipo de atención</FieldLabel><select id="service-mode" value={serviceMode} onChange={(event)=>{const mode=event.target.value as 'counter'|'takeout';setServiceMode(mode);setLineServiceStatus((mode==='counter'?business.counter_payment_timing:business.takeout_payment_timing)==='before_service'?'pending':'delivered')}}><option value="counter">Mostrador</option><option value="takeout">Para llevar</option></select></Field><Button type="button" disabled={working} onClick={(event)=>void createAccount(event as unknown as FormEvent)}><Plus data-icon="inline-start"/> Abrir cuenta</Button></FieldGroup></form><div className="sales-accounts">{accounts.map((account)=> <Button key={account.id} variant={account.id===accountId?'secondary':'outline'} onClick={()=>{setAccountId(account.id);setReceived('');setReceipt(null);setReceiptAccountId('')}}>{account.name}</Button>)}</div>{paidAccounts.length>0&&<div className="sales-history"><p className="eyebrow">RECIBOS ANTERIORES</p>{paidAccounts.map((account)=><Button key={account.id} variant="outline" onClick={()=>void loadReceipt(account.id)}>{account.name} · {new Date(account.paid_at).toLocaleString(business.locale)}</Button>)}</div>}</section>}
      {cash&&accountId&&<section className="business-card"><div className="business-section-title"><div><p className="eyebrow">03 / PRODUCTOS</p><h2>Cuenta seleccionada</h2></div><Badge variant="outline">{selectedAccount?.name}</Badge></div><div className="sales-products">{products.map((product)=> <button type="button" key={product.id} className={`sales-product${selectedProduct===product.id?' selected':''}`} onClick={()=>setSelectedProduct(product.id)}><strong>{product.name}</strong><span>{product.sale_mode==='amount'?'Por importe':'Por cantidad'}</span><b>{formatMinorUnits(BigInt(product.price_minor_units),business.currency,business.locale)}</b></button>)}</div>{selected&&selectedAccount?.status!=='paid'&&<form className="sales-add" onSubmit={(event)=>void addItem(event)}><FieldGroup>{selected.sale_mode==='quantity'?<Field><FieldLabel htmlFor="product-quantity">Cantidad de {selected.name}</FieldLabel><Input id="product-quantity" type="number" min="1" step="1" value={quantity} onChange={(event)=>setQuantity(event.target.value)}/></Field>:<Field><FieldLabel htmlFor="product-amount">Importe de {selected.name} ({business.currency})</FieldLabel><Input id="product-amount" inputMode="decimal" value={amount} onChange={(event)=>setAmount(event.target.value)} placeholder="Ej. 2000"/></Field>}<Field><FieldLabel htmlFor="item-service-status">Estado del producto</FieldLabel><select id="item-service-status" value={lineServiceStatus} onChange={(event)=>setLineServiceStatus(event.target.value as 'delivered'|'pending')}><option value="delivered" disabled={paymentTiming==='before_service'}>Ya entregado</option><option value="pending">Por preparar</option></select><p className="small-note">{paymentTiming==='before_service'?'Cobra antes de entregar; los productos quedan por preparar.':'Entrega todos los productos antes de cobrar.'}</p></Field><Button type="button" disabled={working} onClick={(event)=>void addItem(event as unknown as FormEvent)}>Añadir producto</Button></FieldGroup></form>}<Separator/><ul className="sales-lines">{items.map((item)=><li key={item.id}><span>{item.quantity?`${item.quantity} × `:''}{item.product_name} · {item.service_status==='delivered'?'Entregado':'Por preparar'}</span><strong>{formatMinorUnits(BigInt(item.line_total_minor_units),business.currency,business.locale)}</strong>{item.service_status==='pending'&&<Button size="sm" variant="outline" disabled={working} onClick={()=>void markDelivered(item)}>Marcar entregado</Button>}</li>)}</ul><div className="sales-total"><span>Total</span><strong>{totalLabel}</strong></div>{items.length>0&&selectedAccount?.status!=='paid'&&<form className="sales-pay" onSubmit={(event)=>void pay(event)}><FieldGroup>{cashEntryMode==='exact'?<p className="small-note">Cobro rápido configurado: recibe exactamente {totalLabel}.</p>:<Field><FieldLabel htmlFor="cash-received">Efectivo recibido ({business.currency})</FieldLabel><Input id="cash-received" inputMode="decimal" value={received} onChange={(event)=>setReceived(event.target.value)} placeholder={totalLabel} required/></Field>}<div className="sales-actions">{cashEntryMode==='received'&&<Button type="button" variant="outline" onClick={()=>setReceived(exactPaymentInput)}>Efectivo exacto · {totalLabel}</Button>}<Button type="button" disabled={working} onClick={(event)=>void pay(event as unknown as FormEvent)}>Cobrar cuenta completa</Button></div></FieldGroup></form>}{items.length===0&&<FieldGroup><Field><FieldLabel htmlFor="cancel-reason">Motivo de cancelación sin cobro</FieldLabel><Input id="cancel-reason" value={cancelReason} onChange={(event)=>setCancelReason(event.target.value)} maxLength={500}/></Field><Button variant="outline" disabled={working||!cancelReason.trim()} onClick={()=>void cancelEmptyAccount()}>Cancelar cuenta sin cobro</Button></FieldGroup>}</section>}
      {receipt&&<section className="business-card receipt"><div className="business-section-title"><div><p className="eyebrow">RECIBO INTERNO</p><h2><ReceiptText aria-hidden="true"/> {receipt.business.name}</h2></div><Badge variant={receipt.syncStatus==='pending'?'outline':'secondary'}>{receipt.syncStatus==='pending'?'Cobrado · pendiente de sincronizar':'Cobrado'}</Badge></div><p>{receipt.account.name} · Cobrado {new Date(receipt.paidAt).toLocaleString(business.locale)}</p><ul className="sales-lines">{receipt.items.map((item)=><li key={item.id}><span>{item.quantity?`${item.quantity} × `:''}{item.product_name}</span><strong>{formatMinorUnits(BigInt(item.line_total_minor_units),receipt.business.currency,receipt.business.locale)}</strong></li>)}</ul><Separator/><p>Total <strong>{formatMinorUnits(BigInt(receipt.payment.total_minor_units),receipt.business.currency,receipt.business.locale)}</strong></p><p>Recibido {formatMinorUnits(BigInt(receipt.payment.received_minor_units),receipt.business.currency,receipt.business.locale)} · Cambio {formatMinorUnits(BigInt(receipt.payment.change_minor_units),receipt.business.currency,receipt.business.locale)}</p><p className="small-note">Responsable: {receipt.issuer} · Reemitir este recibo no crea otro cobro.</p><div className="sales-actions">{receipt.syncStatus!=='pending'&&<Button variant="outline" onClick={()=>void loadReceipt(receiptAccountId)}>Consultar de nuevo</Button>}<Button variant="outline" onClick={()=>{setLinkedFrom(receiptAccountId);setAccountName(`${receipt.account.name} · continuación`);setNotice('Escribe y abre la nueva cuenta vinculada al consumo anterior.')}}>Nueva cuenta vinculada</Button></div></section>}
      {receipt&&<section className="business-card"><h2>Correcciones y devoluciones</h2>
        {(receipt.refunds?.length??0)>0&&<div className="sales-history"><p className="eyebrow">REEMBOLSOS REGISTRADOS</p>{receipt.refunds?.some((refund)=>refund.needs_review)&&<p role="status">Reembolsos de más de un celular: requieren revisión humana. La decisión no cambia el efectivo registrado.</p>}{receipt.refunds?.map((refund)=><p key={`${refund.created_at}-${refund.amount_minor_units}`}>{formatMinorUnits(BigInt(refund.amount_minor_units),business.currency,business.locale)} · {refund.reason} · {refund.actor} ({refund.permission}) · Celular {refund.device_id} · Operado {new Date(refund.recorded_at).toLocaleString(business.locale)} · Recibido {new Date(refund.created_at).toLocaleString(business.locale)}</p>)}</div>}
        {(receipt.corrections?.length??0)>0&&<div className="sales-history"><p className="eyebrow">CORRECCIONES DEL REGISTRO</p>{receipt.corrections?.map((correction)=><p key={`${correction.created_at}-${correction.received_minor_units}`}>Recibido corregido: {formatMinorUnits(BigInt(correction.received_minor_units),business.currency,business.locale)} · {correction.reason} · {correction.actor} ({correction.permission}) · Celular {correction.device_id} · Operado {new Date(correction.recorded_at).toLocaleString(business.locale)} · Recibido {new Date(correction.created_at).toLocaleString(business.locale)}</p>)}</div>}
        {(receipt.cancellations?.length??0)>0&&<div className="sales-history"><p className="eyebrow">PRODUCTOS CANCELADOS</p>{receipt.cancellations?.map((cancellation)=><p key={cancellation.id??cancellation.item_id}>{receipt.items.find((item)=>item.id===cancellation.item_id)?.product_name} · {cancellation.reason} · {cancellation.actor} ({cancellation.permission}) · Celular {cancellation.device_id} · Operado {new Date(cancellation.recorded_at).toLocaleString(business.locale)} · Recibido {new Date(cancellation.created_at).toLocaleString(business.locale)}</p>)}</div>}
        {cash&&business.refund_mode!=='disabled'&&<form onSubmit={(event)=>void submitRefund(event)}><FieldGroup><Field><FieldLabel htmlFor="refund-item">Qué se devuelve</FieldLabel><select id="refund-item" value={refundItemId} onChange={(event)=>setRefundItemId(event.target.value)}><option value="">Cobro total pendiente de devolución</option>{business.refund_mode==='total_and_items'&&receipt.items.map((item)=><option key={item.id} value={item.id}>{item.product_name}{item.sale_mode==='amount'?' · línea completa':item.quantity?` · hasta ${item.quantity}`:''}</option>)}</select></Field>{refundItemId&&receipt.items.find((item)=>item.id===refundItemId)?.sale_mode==='quantity'&&<Field><FieldLabel htmlFor="refund-quantity">Cantidad</FieldLabel><Input id="refund-quantity" type="number" min="1" max={receipt.items.find((item)=>item.id===refundItemId)?.quantity??1} value={refundQuantity} onChange={(event)=>setRefundQuantity(event.target.value)}/></Field>}<Field><FieldLabel htmlFor="refund-reason">Motivo del reembolso</FieldLabel><Input id="refund-reason" value={refundReason} onChange={(event)=>setRefundReason(event.target.value)} maxLength={500} required/></Field>{!isOnline&&<p className="small-note">El cobro está guardado en este celular; otro celular podría haberlo reembolsado. Se comprobará al sincronizar.</p>}<Button type="submit" disabled={working||(receipt.syncStatus==='pending'&&isOnline)}>Reembolsar en efectivo</Button></FieldGroup></form>}
        <form onSubmit={(event)=>void submitCorrection(event)}><FieldGroup><Field><FieldLabel htmlFor="correction-received">Efectivo recibido correcto ({business.currency})</FieldLabel><Input id="correction-received" inputMode="decimal" value={correctionReceived} onChange={(event)=>setCorrectionReceived(event.target.value)} required/></Field><Field><FieldLabel htmlFor="correction-reason">Motivo de la corrección</FieldLabel><Input id="correction-reason" value={correctionReason} onChange={(event)=>setCorrectionReason(event.target.value)} maxLength={500} required/></Field><p className="small-note">La corrección conserva el cobro original y no registra una salida de caja.</p><Button type="submit" variant="outline" disabled={working||(receipt.syncStatus==='pending'&&isOnline)}>Corregir el registro</Button></FieldGroup></form>
        <form onSubmit={(event)=>void submitItemCancellation(event)}><FieldGroup><Field><FieldLabel htmlFor="cancel-paid-item">Cancelar un producto cobrado</FieldLabel><select id="cancel-paid-item" value={cancelItemId} onChange={(event)=>setCancelItemId(event.target.value)}><option value="">Selecciona un producto</option>{receipt.items.map((item)=><option key={item.id} value={item.id}>{item.product_name}</option>)}</select></Field><Field><FieldLabel htmlFor="cancel-paid-reason">Motivo de cancelación</FieldLabel><Input id="cancel-paid-reason" value={cancelItemReason} onChange={(event)=>setCancelItemReason(event.target.value)} maxLength={500} required/></Field>{business.refund_mode==='disabled'&&<p className="small-note">No se puede cancelar un producto pagado mientras los reembolsos estén deshabilitados.</p>}{cancelItemId&&<p className="small-note">{(receipt.refundItems??[]).filter((refund)=>refund.item_id===cancelItemId).reduce((sum,refund)=>sum+BigInt(refund.amount_minor_units),0n)<BigInt(receipt.items.find((item)=>item.id===cancelItemId)?.line_total_minor_units??'0')?'Primero registra el reembolso completo permitido del producto.':'El producto cuenta con reembolso completo.'}</p>}<Button type="submit" variant="outline" disabled={working||business.refund_mode==='disabled'||receipt.syncStatus==='pending'||!cancelItemId||!receipt.refundItems?.some((refund)=>refund.item_id===cancelItemId)}>Cancelar producto cobrado</Button></FieldGroup></form>
      </section>}
    </>}
    {notice&&<Alert role="status" data-tone="success"><AlertDescription>{notice}</AlertDescription></Alert>}{error&&<Alert role="alert" data-tone="error"><AlertTitle>Revisa la venta</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
  </main></div>
}
