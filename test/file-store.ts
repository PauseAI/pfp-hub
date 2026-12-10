import type { FileStore } from '@/lib/file-store'

/** A file store in memory for the tests (lib/file-store.ts): what it holds by id, and its refs. */
export function memoryStore(): FileStore & { held: Map<string, Uint8Array> } {
  const held = new Map<string, Uint8Array>()
  return {
    held,
    async put(id, bytes) {
      held.set(id, new Uint8Array(bytes))
      return `ref-${id}`
    },
    async get(id) {
      const bytes = held.get(id)
      return bytes ? new Blob([new Uint8Array(bytes)]).stream() : null
    },
    async remove(id) {
      held.delete(id)
    },
  }
}
