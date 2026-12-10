/**
 * Custom wallpapers for the glass interface, one per account, kept in IndexedDB.
 * localStorage (where the rest of the user's settings live) is capped at ~5 MB
 * for the whole app, so a photo can't go there.
 */

const DB_NAME = 'gradiate-wallpapers'
const STORE = 'wallpapers'
/** Longest side a saved wallpaper is scaled down to. */
const MAX_SIDE = 2560

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = op(db.transaction(STORE, mode).objectStore(STORE))
      req.onsuccess = () => resolve(req.result as T)
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}

export const saveWallpaper = (key: string, blob: Blob) => run<void>('readwrite', (s) => s.put(blob, key))

export const loadWallpaper = async (key: string): Promise<Blob | null> =>
  (await run<Blob | undefined>('readonly', (s) => s.get(key))) ?? null

export const deleteWallpaper = (key: string) => run<void>('readwrite', (s) => s.delete(key))

/** Drops every account's wallpaper (used by "Remove all data from this device"). */
export function deleteAllWallpapers(): Promise<void> {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME)
    req.onsuccess = req.onerror = req.onblocked = () => resolve()
  })
}

/**
 * Decodes a picked image and re-encodes it no bigger than [MAX_SIDE], so a 40 MP
 * phone photo doesn't sit in storage or get decoded at full size on every load.
 */
export async function prepareWallpaper(file: File): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error("Couldn't read that image. Try a JPG, PNG or WebP.")
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9))
  if (!blob) throw new Error("Couldn't process that image.")
  return blob
}
