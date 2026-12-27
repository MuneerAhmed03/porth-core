import { DatabaseError } from './values'

export function snapshot(bytes?: Uint8Array): Promise<Uint8Array | undefined> {
  return new Promise((resolve, reject) => {
    let failed = false
    const fail = () => {
      failed = true
      reject(new DatabaseError('PERSISTENCE', 'Cannot access the SQLite snapshot in IndexedDB'))
    }
    try {
      const request = indexedDB.open('porth-sqlite', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('files')
      request.onerror = request.onblocked = fail
      request.onsuccess = () => {
        const db = request.result
        try {
          if (failed) return
          const tx = db.transaction('files', bytes ? 'readwrite' : 'readonly')
          const files = tx.objectStore('files')
          const read = bytes ? undefined : files.get('porth.db')
          if (bytes) files.put(bytes, 'porth.db')
          tx.oncomplete = () => resolve(read?.result)
          tx.onabort = fail
        } catch {
          fail()
        } finally {
          db.close()
        }
      }
    } catch {
      fail()
    }
  })
}
