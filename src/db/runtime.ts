import type initSqlJs from 'sql.js'
import { DatabaseError } from './values'

// Only the browser fallback needs these assets. Update both hashes with the version.
const base = 'https://cdn.jsdelivr.net/npm/sql.js@1.10.2/dist/sql-wasm'
const scriptHash = 'sha384-/2HxK3kObxd3+ww+DG94zYpLU1yodAI1+vAauuriYyEXkQ+zBvXYvJPL9Ey87/lN'
const wasmHash = 'sha384-xG8HaQIIzolPrP9cNsl+BD9RwaP5yW7YctFw0B+V+EBqfr0iELik9BtdtsCljFs2'

declare global {
  var __porthSqlJsInit: (() => ReturnType<typeof initSqlJs>) | undefined
}

type Initializer = typeof initSqlJs

async function loadBrowserSQLite() {
  if (globalThis.__porthSqlJsInit) return globalThis.__porthSqlJsInit()
  const script = document.createElement('script')
  script.src = base + '.js'
  script.integrity = scriptHash
  script.crossOrigin = 'anonymous'
  const loaded = new Promise<Initializer>((resolve, reject) => {
    script.onload = () => {
      const init = window.initSqlJs
      if (init) resolve(init)
      else reject(new Error('SQLite initializer missing'))
    }
    script.onerror = reject
    document.head.appendChild(script)
  })
  try {
    const [init, binary] = await Promise.all([
      loaded,
      fetch(base + '.wasm', { integrity: wasmHash }).then(response => {
        if (!response.ok) throw new Error('SQLite download failed')
        return response.arrayBuffer()
      })
    ])
    const options = { wasmBinary: binary, useOldExtensionFunctions: true }
    return await init(options)
  } finally {
    script.remove()
  }
}

let runtime: ReturnType<typeof initSqlJs> | undefined

export function browserSQLite() {
  runtime ??= loadBrowserSQLite().catch(() => {
    runtime = undefined
    throw new DatabaseError('SQLITE_UNAVAILABLE', 'Cannot load browser SQLite. Check access to cdn.jsdelivr.net and retry.')
  })
  return runtime
}
