import { DatabaseError } from './db/values'
import type { QueryMode } from './db/types'

interface Bridge {
  requestPermission?(name: string): string
  storageGet(key: string): string
  storageSet(key: string, value: string): string
  storageDelete(key: string): string
  storageClear(): string
  storageKeys(): string
  dbQuery(sql: string, paramsJson: string | null, mode: QueryMode, token?: string): string
  dbQueryRaw(sql: string, paramsJson: string | null, method: string, token?: string): string
  dbBatch?(statements: string): string
  dbAbort?(token: string): string
}

interface Port {
  postMessage(message: string): void
  onmessage: ((event: MessageEvent<string>) => void) | null
}

type Client = <K extends keyof Bridge>(method: K, ...args: Parameters<NonNullable<Bridge[K]>>) => Promise<string>

declare global {
  interface Window {
    AndroidBridge: Bridge | undefined
    PorthNative?: Port
    __porthClient?: Client
  }
}

function connect(port: Port): Client {
  let sequence = 0
  let hidden = false
  type Reply = { result?: unknown; error?: unknown }
  const pending = new Map<number, (reply: Reply) => void>()
  port.onmessage = event => {
    // A corrupt envelope cannot reliably identify its caller. Let its deadline expire.
    let reply
    try { reply = JSON.parse(event.data) } catch { return }
    pending.get(reply?.id)?.(reply)
  }
  window.addEventListener?.('pagehide', () => {
    hidden = true
    for (const finish of pending.values()) finish({})
  })
  window.addEventListener?.('pageshow', () => { hidden = false })
  return (method, ...args) => new Promise((resolve, reject) => {
    if (hidden) return reject(new DatabaseError('CLOSED', 'Document is no longer active'))
    const id = ++sequence
    const timer = setTimeout(() => pending.get(id)?.({}), 30_000)
    function cleanup() {
      clearTimeout(timer)
      pending.delete(id)
    }
    pending.set(id, ({ result, error }) => {
      cleanup()
      if (typeof error === 'string') return reject(new Error(error))
      if (typeof result === 'string') return resolve(result)
      reject(new DatabaseError('OUTCOME_UNKNOWN', 'Native reply unavailable. Check saved state before retrying.'))
    })
    try {
      port.postMessage(JSON.stringify({ id, method, args }))
    } catch (error) {
      cleanup()
      reject(error)
    }
  })
}

export function isAndroid(): boolean {
  return typeof window !== 'undefined' && Boolean(window.PorthNative || window.AndroidBridge)
}

export async function callNative<K extends keyof Bridge>(method: K, ...args: Parameters<NonNullable<Bridge[K]>>) {
  if (window.PorthNative) {
    const client = window.__porthClient ??= connect(window.PorthNative)
    return client(method, ...args)
  }
  // Compatibility with previously installed development shells.
  const legacy = window.AndroidBridge!
  return (legacy[method] as (...args: Parameters<NonNullable<Bridge[K]>>) => string).apply(legacy, args)
}
