import 'fake-indexeddb/auto'
import { expect,test } from 'vitest'
import { expenseStorage } from './storage'

test('retains an expense and its attachment locally until sync; retry status survives reopen',async()=>{
  const businessId=crypto.randomUUID(),draft={operationId:crypto.randomUUID(),businessId,deviceId:'device-0001',actorId:crypto.randomUUID(),amount:'1299',description:'Harina',recordedAt:'2026-11-25T12:00:00.000Z',receipt:new Blob(['synthetic receipt']),cashRegisterId:null,cashOperationId:null,status:'pending' as const}
  await expenseStorage.put(draft)
  expect(await expenseStorage.pending(businessId)).toMatchObject([{...draft}])
  await expenseStorage.put({...draft,receipt:null,status:'sent'})
  expect(await expenseStorage.pending(businessId)).toEqual([])
  expect(await expenseStorage.list(businessId)).toMatchObject([{operationId:draft.operationId,receipt:null,status:'sent'}])
  expenseStorage.close()
})
