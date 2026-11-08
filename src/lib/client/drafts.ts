export type Draft = { raw: string; baseHash: string; updated: string };
export const deleteDraft = (key: string) => putDraft(key, undefined);
async function database() {
  return new Promise<IDBDatabase>((yes, no) => {
    const r = indexedDB.open('novel-maker-drafts', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('drafts');
    r.onsuccess = () => yes(r.result);
    r.onerror = () => no(r.error);
  });
}
export async function getDraft(key: string): Promise<Draft | undefined> {
  const db = await database();
  try {
    return await new Promise((yes, no) => {
      const r = db.transaction('drafts').objectStore('drafts').get(key);
      r.onsuccess = () => yes(r.result);
      r.onerror = () => no(r.error);
    });
  } finally {
    db.close();
  }
}
export async function putDraft(key: string, value: Draft | undefined) {
  const db = await database();
  try {
    await new Promise<void>((yes, no) => {
      const t = db.transaction('drafts', 'readwrite');
      if (value) t.objectStore('drafts').put(value, key);
      else t.objectStore('drafts').delete(key);
      t.oncomplete = () => yes();
      t.onerror = () => no(t.error);
    });
  } finally {
    db.close();
  }
}
