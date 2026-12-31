// Imported audio files live in IndexedDB; scenes only keep their ids.
const DB = 'hyperframe-audio', STORE = 'assets';
let opening = null;

function db() {
  return (opening ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => {
      // Safari can drop the connection in the background; reopen on the next use.
      req.result.onclose = () => { opening = null; };
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  }).catch((e) => { opening = null; throw e; }));
}

async function run(mode, work) {
  const tx = (await db()).transaction(STORE, mode);
  return new Promise((resolve, reject) => {
    const req = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error('Audio storage failed'));
  });
}

export const putAudio = (asset) => run('readwrite', (s) => s.put(asset));
export const getAudio = (id) => run('readonly', (s) => s.get(id));
export const deleteAudio = (id) => run('readwrite', (s) => s.delete(id));
