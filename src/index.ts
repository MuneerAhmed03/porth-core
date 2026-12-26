export { Storage } from './storage/index'
export { DB } from './db/index'

export { DatabaseError } from './db/values'

import { callNative } from './bridge'

export const Permissions = {
  async request(name: string): Promise<boolean> {
    if (typeof window === 'undefined' || !window.PorthNative) return false
    return await callNative('requestPermission', name) === 'true'
  }
}
