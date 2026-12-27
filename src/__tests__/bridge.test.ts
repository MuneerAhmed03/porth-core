import { expect, it, vi } from 'vitest'
import { callNative } from '../bridge'

it('routes responses to their callers even when replies arrive out of order', async () => {
  const requests: number[] = []
  const port = { postMessage: (data: string) => requests.push(JSON.parse(data).id), onmessage: null }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { PorthNative: port } })
  const results = Promise.all([callNative('storageGet', 'a'), callNative('storageGet', 'b')])
  for (const id of requests.reverse()) {
    window.PorthNative!.onmessage!(new MessageEvent('message', {data: JSON.stringify({id, result:String(id)})}))
  }
  expect(await results).toEqual(['1', '2'])
})

it('asks the shell for an explicit permission and handles browser fallback', async () => {
  const { Permissions } = await import('../index')
  const port = {
    onmessage: null,
    postMessage(data: string) {
      const {id, method, args} = JSON.parse(data)
      expect([method, ...args]).toEqual(['requestPermission', 'CAMERA'])
      window.PorthNative!.onmessage!(new MessageEvent('message', { data: JSON.stringify({id, result:'true'}) }))
    }
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {PorthNative:port} })
  expect(await Permissions.request('CAMERA')).toBe(true)
  delete window.PorthNative
  expect(await Permissions.request('CAMERA')).toBe(false)
})
it('releases the queue after a lost batch reply without replaying writes', async () => {
  vi.useFakeTimers()
  try {
    const requests: { id: number; method: string }[] = []
    const port = { postMessage: (data: string) => requests.push(JSON.parse(data)), onmessage: null }
    vi.stubGlobal('window', { PorthNative: port })
    const { DB } = await import('../db/index')
    const save = DB.batch([{ sql: 'INSERT INTO items VALUES (1)' }, { sql: 'DELETE FROM drafts' }])
    const failed = expect(save).rejects.toMatchObject({ code: 'OUTCOME_UNKNOWN' })
    const next = DB.all('SELECT * FROM items')
    const send = (data: string) => window.PorthNative!.onmessage!(new MessageEvent('message', { data }))
    await vi.advanceTimersByTimeAsync(0)
    send('malformed')
    await vi.advanceTimersByTimeAsync(30_000)
    await failed
    expect(requests.map(r => r.method)).toEqual(['dbBatch', 'dbQuery'])
    send(JSON.stringify({ id: requests[0].id, result: '[]' }))
    send(JSON.stringify({ id: requests[1].id, result: '[{"id":1}]' }))
    expect(await next).toEqual([{ id: 1 }])
  } finally {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  }
})
