// Simular semana, próximo torneio ou semestre num Web Worker, sem travar a tela.
// Sem worker (arquivo único aberto do disco, navegador sem suporte ou window.__noWorker), roda na thread da tela como antes.
const SIM = { worker: null, broken: false, busy: false, job: null };
function isSimBusy() { return SIM.busy; }
// Para a simulação em andamento. No worker, descarta tudo (o estado fica como antes); sem worker, para ao fim da semana atual.
function stopSim() {
  if (!SIM.busy) return;
  const j = SIM.job;
  if (j && SIM.worker) { SIM.worker.terminate(); SIM.worker = null; SIM.job = null; SIM.busy = false; j.reject(Object.assign(new Error("Simulação parada."), { stopped: true })); }
  else SIM.stop = true;
}
function simWorker() {
  if (window.__noWorker || SIM.broken || typeof Worker === "undefined" || location.protocol === "file:") return null;
  if (SIM.worker) return SIM.worker;
  try {
    const w = new Worker(`js/worker/sim-worker.js?v=${window.CS_VERSION || ""}`);
    w.postMessage({ type: "init", data: CS_DATA });
    w.onmessage = ev => { const j = SIM.job; if (!j) return; const m = ev.data;
      if (m.type === "progress") j.onProgress && j.onProgress(m.week);
      else if (m.type === "done") { SIM.job = null; j.resolve(m); }
      else if (m.type === "error") { SIM.job = null; j.reject(new Error(m.message)); } };
    w.onerror = ev => { SIM.broken = true; SIM.worker = null; const j = SIM.job; SIM.job = null; if (j) j.reject(new Error(ev.message || "worker")); };
    SIM.worker = w;
  } catch (e) { SIM.broken = true; }
  return SIM.worker;
}
// Caminho síncrono: uma semana por tique, como o runWeeks original.
function simulateSync(mode, onProgress) {
  return new Promise(resolve => {
    const semBefore = SS.st.sem, yearBefore = SS.st.year;
    const doneBefore = SS.st.events.filter(e => e.status === "done" && e.tier !== "qual").length;
    const step = () => {
      finishWeek();
      onProgress && onProgress(Math.min(SS.st.week, SEMW));
      const doneNow = SS.st.events.filter(e => e.status === "done" && e.tier !== "qual").length;
      const semChanged = SS.st.sem !== semBefore || SS.st.year !== yearBefore;
      if (SIM.stop) { SIM.stop = false; return resolve(); }
      if (mode === "week" || semChanged || SS.st.week > SEMW || (mode === "event" && doneNow > doneBefore)) resolve(); else setTimeout(step, 0);
    };
    setTimeout(step, 30);
  });
}
// Resultados já jogados (evento|índice|placares). Serve para garantir que nada que o jogador já viu mude depois.
function playedKeys(st) {
  const out = [];
  for (const e of st.events) e.series.forEach((c, i) => { if (c.maps && c.maps.length) out.push(`${e.id}|${i}|${c.a}|${c.b}|${c.maps.map(m => m.s.join("-")).join(",")}`); });
  return out;
}
// mode: "week" | "event" | "semester". Resolve quando SS.st já é o estado final.
function simulate(mode, onProgress) {
  if (SIM.busy || !SS.st) return Promise.resolve(false);
  SIM.busy = true; SS.hold = null;
  const w = simWorker();
  const finish = () => { SIM.busy = false; return true; };
  if (!w) return simulateSync(mode, onProgress).then(finish, e => { SIM.busy = false; throw e; });
  const live = !!LIVE.gen;
  const msg = { type: "run", mode, live, cursor: live ? LIVE.cursor : 0, snap: live ? LIVE.snap : JSON.stringify(SS.st) };
  // Com a semana em andamento, o worker refaz os jogos já vistos a partir do começo da semana. Se algum sair diferente
  // (código do worker diferente do da tela, por exemplo logo depois de uma atualização), o resultado do worker é
  // descartado e a simulação termina na própria tela, a partir do que o jogador já viu.
  const seen = live ? playedKeys(SS.st) : null;
  return new Promise((resolve, reject) => { SIM.job = { resolve, reject, onProgress }; w.postMessage(msg); })
    .then(m => {
      const nst = JSON.parse(m.st);
      if (seen) {
        const got = new Set(playedKeys(nst)), lost = seen.filter(k => !got.has(k));
        if (lost.length) {
          console.warn("worker refez jogos já vistos com outro resultado; terminando na tela", lost.slice(0, 3));
          if (SIM.worker) { SIM.worker.terminate(); SIM.worker = null; }
          if (SIM.mismatch) SIM.broken = true; SIM.mismatch = true;
          return simulateSync(mode, onProgress).then(finish, e => { SIM.busy = false; throw e; });
        }
      }
      SS.st = nst;
      // O worker guarda a memória que usou (uma temporada inteira montada e simulada). Depois de um semestre ele é
      // descartado e o próximo clique cria outro: a aba não acumula a memória de todos os semestres.
      if ((mode === "semester" || m.ended) && SIM.worker) { SIM.worker.terminate(); SIM.worker = null; }
      LIVE.gen = null; LIVE.peek = null; LIVE.snap = null; LIVE.cursor = 0;
      SS.hold = m.ended ? null : SS.st.week - 1;
      if (m.ended) { SS.tab = "hist"; const mj = m.ended.major; toast(mj && ST(mj) ? `Semestre encerrado. Campeão do Major: ${ST(mj).name}.` : "Semestre encerrado."); }
      return finish();
    }, e => { SIM.busy = false; if (e && e.stopped) throw e; console.error(e); SIM.broken = true; return simulate(mode, onProgress); });
}
