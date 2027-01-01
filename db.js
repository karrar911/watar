// تخزين كل شيء داخل الجهاز (IndexedDB): بيانات الأغاني، الملفات، البلاي ليستات، الإعدادات
let dbp;
function open() {
  return dbp ||= new Promise((ok, no) => {
    const r = indexedDB.open('watar', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('tracks', { keyPath: 'id' });
      d.createObjectStore('files', { keyPath: 'id' });
      d.createObjectStore('playlists', { keyPath: 'id' });
      d.createObjectStore('meta', { keyPath: 'id' });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
const wrap = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export async function all(store) { return wrap((await open()).transaction(store).objectStore(store).getAll()); }
export async function get(store, id) { return wrap((await open()).transaction(store).objectStore(store).get(id)); }

// كتابة وحدة أو أكثر بعملية وحدة: إما تنحفظ كلها أو ما ينحفظ شي
// hooks.before يسجل وقت كل تعديل حتى تندمج المكتبتين صح. raw = تعديل جاي من الجهاز الثاني
export const hooks = { before: null, after: null };
export async function write(ops, raw = false) {
  if (!raw) ops = hooks.before?.(ops) || ops;
  await writeRaw(ops);
  if (!raw) hooks.after?.();
}
async function writeRaw(ops) {
  const d = await open();
  const stores = [...new Set(ops.map(o => o.store))];
  if (!stores.length) return;
  return new Promise((ok, no) => {
    const t = d.transaction(stores, 'readwrite');
    t.oncomplete = () => ok();
    t.onerror = t.onabort = () => no(t.error || new Error('تعذر الحفظ'));
    for (const o of ops) {
      const s = t.objectStore(o.store);
      if (o.del) s.delete(o.del); else s.put(o.put);
    }
  });
}
export const put = (store, value) => write([{ store, put: value }]);
export const del = (store, id) => write([{ store, del: id }]);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
