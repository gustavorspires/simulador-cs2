// Save da temporada: agrupa pedidos, compacta fora do clique (worker) e grava no localStorage.
// Formato inalterado: "Z1:" + LZ(JSON) ou "Z1P<cursor>:" + LZ(snapshot do início da semana).
const SKEY = "cssim-season-v1";
const PERSIST = { dirty: false, timer: null, seq: 0, lastText: null, lastZ: null, worker: null, broken: false, jobs: new Map(), nextId: 1 };

function lzWorker() {
  if (PERSIST.worker || PERSIST.broken || window.__noWorker || typeof Worker === "undefined" || location.protocol === "file:") return PERSIST.worker;
  try {
    const w = new Worker("js/worker/lz-worker.js");
    w.onmessage = ev => { const j = PERSIST.jobs.get(ev.data.id); if (j) { PERSIST.jobs.delete(ev.data.id); j.resolve(ev.data.z); } };
    w.onerror = () => { PERSIST.broken = true; PERSIST.worker = null; for (const [id, j] of PERSIST.jobs) { PERSIST.jobs.delete(id); j.resolve(CSLZ.pack(j.text)); } };
    PERSIST.worker = w;
  } catch (e) { PERSIST.broken = true; }
  return PERSIST.worker;
}
// Compacta um texto; usa o último resultado se o texto não mudou.
function lzPack(text) {
  if (text === PERSIST.lastText) return Promise.resolve(PERSIST.lastZ);
  const done = z => { PERSIST.lastText = text; PERSIST.lastZ = z; return z; };
  const w = lzWorker();
  if (!w) return Promise.resolve(done(CSLZ.pack(text)));
  const id = PERSIST.nextId++;
  return new Promise(resolve => { PERSIST.jobs.set(id, { text, resolve }); w.postMessage({ id, text }); }).then(done);
}
function savePayload() {
  if (!SS.st) return null;
  return LIVE.gen ? { prefix: `Z1P${LIVE.cursor}:`, text: LIVE.snap } : { prefix: "Z1:", text: JSON.stringify(SS.st) };
}
function writeSave(raw) {
  try { localStorage.setItem(SKEY, raw); return true; }
  catch (e) { toast("Não foi possível salvar a temporada neste navegador (sem espaço ou armazenamento bloqueado)."); return false; }
}
// Grava agora. Se outro save começar depois deste, só o mais novo é escrito.
function flushSave() {
  clearTimeout(PERSIST.timer); PERSIST.timer = null; PERSIST.dirty = false;
  const pl = savePayload(); if (!pl) return Promise.resolve();
  const seq = ++PERSIST.seq;
  return lzPack(pl.text).then(z => { if (seq === PERSIST.seq) writeSave(pl.prefix + z); });
}
// Pede um save; vários pedidos seguidos viram um só, fora do clique.
function scheduleSave() {
  PERSIST.off = false; PERSIST.dirty = true;
  if (PERSIST.timer) return;
  const run = () => { PERSIST.timer = null; if (PERSIST.dirty) flushSave(); };
  PERSIST.timer = typeof requestIdleCallback === "function" ? setTimeout(() => requestIdleCallback(run, { timeout: 1000 }), 150) : setTimeout(run, 150);
}
// Saída da página: grava de forma síncrona se houver algo pendente.
function saveSeasonSync() {
  const pl = savePayload(); if (!pl) return;
  const z = pl.text === PERSIST.lastText ? PERSIST.lastZ : CSLZ.pack(pl.text);
  PERSIST.seq++; writeSave(pl.prefix + z);
}
// Descarta saves pendentes (temporada apagada ou save importado por cima).
function cancelSaves() { clearTimeout(PERSIST.timer); PERSIST.timer = null; PERSIST.dirty = false; PERSIST.seq++; PERSIST.off = true; }
addEventListener("pagehide", () => { if (!PERSIST.off && (PERSIST.dirty || PERSIST.jobs.size)) saveSeasonSync(); });
function loadSeason() {
  const raw = localStorage.getItem(SKEY);
  if (!raw) return null;
  if (raw.startsWith("Z1:")) return JSON.parse(CSLZ.unpack(raw.slice(3)));
  if (raw.startsWith("Z1P")) { const i = raw.indexOf(":"); return { v: 3, pending: { cursor: +raw.slice(3, i), snap: CSLZ.unpack(raw.slice(i + 1)) } }; }
  return JSON.parse(raw);   // formato antigo, sem compressão
}
