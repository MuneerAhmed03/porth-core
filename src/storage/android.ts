import { callNative } from '../bridge'

const ERROR_PREFIX = 'error:'
const NULL_SENTINEL = '__porth_null__'

function throwIfBridgeError(result: string): void {
  if (result.startsWith(ERROR_PREFIX)) {
    throw new Error(result.slice(ERROR_PREFIX.length))
  }
}

export class AndroidStorage {
  async set(key: string, value: unknown): Promise<void> {
    const result = await callNative('storageSet', key, JSON.stringify(value))
    throwIfBridgeError(result)
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    const result = await callNative('storageGet', key)
    if (result === NULL_SENTINEL) {
      return null
    }
    return JSON.parse(result) as T
  }

  async delete(key: string): Promise<void> {
    const result = await callNative('storageDelete', key)
    throwIfBridgeError(result)
  }

  async clear(): Promise<void> {
    const result = await callNative('storageClear')
    throwIfBridgeError(result)
  }

  async keys(): Promise<string[]> {
    const result = await callNative('storageKeys')
    return JSON.parse(result) as string[]
  }
}

