// Fotos guardadas só no aparelho (IndexedDB).
const DB = 'grao', STORE = 'shots';
let dbp = null;

function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

function tx(mode, fn) {
  return db().then(d => new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => res(req && req.result);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error('abort'));
  }));
}

export const addShot = shot => tx('readwrite', s => s.add(shot));
export const allShots = () => tx('readonly', s => s.getAll());
export const deleteShot = id => tx('readwrite', s => s.delete(id));
export const putShot = shot => tx('readwrite', s => s.put(shot));
