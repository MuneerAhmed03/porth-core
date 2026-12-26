import { expect, it } from 'vitest'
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
