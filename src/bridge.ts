import type { QueryMode } from './db/types'

interface Bridge {
  requestPermission?(name: string): string
  storageGet(key: string): string
  storageSet(key: string, value: string): string
  storageDelete(key: string): string
  storageClear(): string
  storageKeys(): string
  dbQuery(sql: string, paramsJson: string | null, mode: QueryMode): string
  dbQueryRaw(sql: string, paramsJson: string | null, method: string): string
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
  const pending = new Map<number, { resolve: (value: string) => void; reject: (error: Error) => void }>()
  port.onmessage = event => {
    const { id, result, error } = JSON.parse(event.data)
    const request = pending.get(id)
    if (!request) return
    pending.delete(id)
    if (error) request.reject(new Error(error))
    else request.resolve(result)
  }
  return (method, ...args) => new Promise((resolve, reject) => {
    const id = ++sequence
    pending.set(id, { resolve, reject })
    try {
      port.postMessage(JSON.stringify({ id, method, args }))
    } catch (error) {
      pending.delete(id)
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
