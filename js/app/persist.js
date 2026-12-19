// Save da temporada: agrupa pedidos, compacta fora do clique (worker) e grava no localStorage.
// Formato inalterado: "Z1:" + LZ(JSON) ou "Z1P<cursor>:" + LZ(snapshot do início da semana).
const SKEY = "cssim-season-v1";
const PERSIST = { dirty: false, timer: null, seq: 0, lastText: null, lastZ: null, worker: null, broken: false, jobs: new Map(), nextId: 1, wait: null };

function lzWorker() {
  if (PERSIST.worker || PERSIST.broken || window.__noWorker || typeof Worker === "undefined" || location.protocol === "file:") return PERSIST.worker;
  try {
    const w = new Worker(`js/worker/lz-worker.js?v=${window.CS_VERSION || ""}`);
    w.onmessage = ev => { const j = PERSIST.jobs.get(ev.data.id); if (j) { PERSIST.jobs.delete(ev.data.id); j.resolve(ev.data.z); } lzNext(); };
    w.onerror = () => {
      PERSIST.broken = true; PERSIST.worker = null;
      const all = [...PERSIST.jobs.values()].concat(PERSIST.wait ? [PERSIST.wait] : []); PERSIST.jobs.clear(); PERSIST.wait = null;
      for (const j of all) j.resolve(CSLZ.pack(j.text));
    };
    PERSIST.worker = w;
  } catch (e) { PERSIST.broken = true; }
  return PERSIST.worker;
}
// Compacta um texto; usa o último resultado se o texto não mudou.
// No worker vai um texto por vez. Pedido que chega com ele ocupado espera, e um pedido mais novo toma o lugar do que
// esperava (que resolve com null: um save mais novo já foi pedido). Antes cada pedido ia direto para o worker, e numa
// simulação seguida a fila juntava várias cópias da temporada inteira na memória da aba.
function lzPack(text) {
  if (text === PERSIST.lastText) return Promise.resolve(PERSIST.lastZ);
  const done = z => { if (z != null) { PERSIST.lastText = text; PERSIST.lastZ = z; } return z; };
  const w = lzWorker();
  if (!w) return Promise.resolve(done(CSLZ.pack(text)));
  return new Promise(resolve => {
    if (PERSIST.wait) PERSIST.wait.resolve(null);
    PERSIST.wait = { text, resolve };
    lzNext();
  }).then(done);
}
function lzNext() {
  const w = PERSIST.worker;
  if (!w || PERSIST.jobs.size || !PERSIST.wait) return;
  const j = PERSIST.wait, id = PERSIST.nextId++; PERSIST.wait = null;
  PERSIST.jobs.set(id, j); w.postMessage({ id, text: j.text });
}
function seenSig(st) { let h = 0; for (const k of playedKeys(st)) for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function savePayload() {
  if (!SS.st) return null;
  // No meio da semana guarda o começo dela, quantos jogos já foram vistos, a versão do código e uma assinatura dos
  // resultados vistos (para avisar se, ao recarregar com outra versão, a semana sair diferente).
  return LIVE.gen ? { prefix: `Z1P${LIVE.cursor}.${window.CS_VERSION || ""}.${seenSig(SS.st)}:`, text: LIVE.snap } : { prefix: "Z1:", text: JSON.stringify(SS.st) };
}
function writeSave(raw) {
  if (store.setRaw(SKEY, raw)) return true;
  toast("Não foi possível salvar a temporada neste navegador (sem espaço ou armazenamento bloqueado)."); return false;
}
// Grava agora. Se outro save começar depois deste, só o mais novo é escrito.
function flushSave() {
  clearTimeout(PERSIST.timer); PERSIST.timer = null; PERSIST.dirty = false;
  const pl = savePayload(); if (!pl) return Promise.resolve();
  const seq = ++PERSIST.seq;
  return lzPack(pl.text).then(z => { if (z != null && seq === PERSIST.seq) writeSave(pl.prefix + z); });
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
// Outra aba gravou a temporada: esta para de salvar, para não sobrescrever o progresso de lá com um estado mais velho.
addEventListener("storage", e => {
  if (e.key !== SKEY || PERSIST.off) return;
  cancelSaves();
  toast("A temporada foi alterada em outra aba. Esta aba parou de salvar; recarregue a página para continuar daqui.", 15000);
});
addEventListener("pagehide", () => { if (!PERSIST.off && (PERSIST.dirty || PERSIST.jobs.size || PERSIST.wait)) saveSeasonSync(); });
function loadSeason() {
  const raw = store.getRaw(SKEY);
  if (!raw) return null;
  if (raw.startsWith("Z1:")) return JSON.parse(CSLZ.unpack(raw.slice(3)));
  if (raw.startsWith("Z1P")) { const i = raw.indexOf(":"), [cur, ver, sig] = raw.slice(3, i).split("."); return { v: 3, pending: { cursor: +cur, ver, sig, snap: CSLZ.unpack(raw.slice(i + 1)) } }; }
  return JSON.parse(raw);   // formato antigo, sem compressão
}

// ---------- Backups automáticos (IndexedDB, fora do limite do localStorage) ----------
// Antes de encerrar o semestre guarda uma cópia completa do save; ficam as 3 mais novas.
const BACKUP_MAX = 3;
function bkDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("Este navegador não guarda backups."));
    const rq = indexedDB.open("cssim-backups", 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore("saves", { keyPath: "id" });
    rq.onsuccess = () => resolve(rq.result); rq.onerror = () => reject(rq.error);
  });
}
function bkTx(mode, fn) { return bkDb().then(db => new Promise((resolve, reject) => { const tx = db.transaction("saves", mode), s = tx.objectStore("saves"); const out = fn(s); tx.oncomplete = () => { db.close(); resolve(out && out.result !== undefined ? out.result : out); }; tx.onerror = () => { db.close(); reject(tx.error); }; })); }
function listBackups() { return bkTx("readonly", s => s.getAll()).then(l => (l || []).sort((a, b) => b.id - a.id)).catch(() => []); }
function getBackup(id) { return bkTx("readonly", s => s.get(id)); }
async function backupNow(reason) {
  if (!SS.st) return null;
  // O retrato é tirado agora, de forma síncrona; a compactação e a gravação seguem em segundo plano. Na virada do
  // semestre o simulador não espera por elas: compactar um save grande levava segundos e travava a passagem.
  if (typeof saveDb === "function") saveDb();
  const st = SS.st, id = Date.now(), label = `Temporada ${st.year} · ${st.sem}º sem · semana ${Math.min(st.week, SEMW)}`;
  const pending = PERSIST.dirty || PERSIST.timer || PERSIST.jobs.size || PERSIST.wait, pl = pending ? savePayload() : null;
  let seasonRaw = null;
  if (pl) {
    clearTimeout(PERSIST.timer); PERSIST.timer = null; PERSIST.dirty = false;
    const seq = ++PERSIST.seq, z = (await lzPack(pl.text)) ?? CSLZ.pack(pl.text);   // null: outro save tomou a vez na fila
    seasonRaw = pl.prefix + z;
    if (seq === PERSIST.seq) writeSave(seasonRaw);   // se já houver um save mais novo (depois da virada), ele vale
  }
  const keys = store.dump(SAVE_KEYS);
  if (seasonRaw) keys[SKEY] = seasonRaw;   // o backup é do estado de antes da virada, mesmo que o save já tenha avançado
  const obj = { id, app: "cssim", fmt: 1, at: new Date(id).toISOString(), reason, label, keys };
  try {
    await bkTx("readwrite", s => s.put(obj));
    const all = await listBackups();
    if (all.length > BACKUP_MAX) await bkTx("readwrite", s => { for (const b of all.slice(BACKUP_MAX)) s.delete(b.id); });
    return obj;
  } catch (e) { console.warn("backup", e); return null; }
}
