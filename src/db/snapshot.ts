import { DatabaseError } from './values'

export async function snapshot(bytes?: Uint8Array): Promise<Uint8Array | undefined> {
  const request = indexedDB.open('porth-sqlite', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('files')
  return new Promise((resolve, reject) => {
    const fail = () => reject(new DatabaseError('PERSISTENCE', 'Cannot access the SQLite snapshot in IndexedDB'))
    request.onerror = fail
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('files', bytes ? 'readwrite' : 'readonly')
      const files = tx.objectStore('files')
      const read = bytes ? undefined : files.get('porth.db')
      if (bytes) files.put(bytes, 'porth.db')
      tx.oncomplete = () => resolve(read?.result)
      tx.onabort = fail
      db.close()
    }
  })
}
