// Simula semanas a partir de um estado (e, opcionalmente, de uma semana em andamento).
// Mesma lógica de stepGame/finishWeek da interface; usada pelo worker e pelos testes no Node.
const CSSimRun = (() => {
  const RU = (typeof CSRules !== "undefined") ? CSRules : require("./rules.js"), SEM = RU.SEM_WEEKS;   // semanas do semestre
  // opts: { mode: "week"|"event"|"semester", live: bool, cursor: número de jogos já jogados na semana }
  function run(S, st, opts, onProgress) {
    let gen = null, peek = null, ended = null;
    const pull = () => { const r = gen.next(); if (r.done) { gen = null; peek = null; if (r.value && r.value.semesterEnded) ended = r.value.semesterEnded; } return r; };
    const peekNext = () => { while (gen) { const r = pull(); if (r.done) return; if (r.value.type === "pending") { peek = r.value; return; } } };
    const finishWeek = () => {
      if (!gen) { gen = S.weekGen(st, st.db); peek = null; if (st.week > SEM) { while (gen) pull(); return; } }
      while (gen) { if (peek) { pull(); peek = null; } peekNext(); }
    };
    if (opts.live) {
      gen = S.weekGen(st, st.db);
      let n = 0; while (gen && n < (opts.cursor || 0)) { const r = pull(); if (!r.done && r.value.type === "played") n++; }
      peekNext();
    }
    const doneBefore = st.events.filter(e => e.status === "done" && RU.T(e).listed).length;
    const semBefore = st.sem, yearBefore = st.year;
    for (;;) {
      finishWeek();
      if (onProgress) onProgress(Math.min(st.week, SEM));
      const doneNow = st.events.filter(e => e.status === "done" && RU.T(e).listed).length;
      const semChanged = st.sem !== semBefore || st.year !== yearBefore;
      if (opts.mode === "week" || semChanged || st.week > SEM || (opts.mode === "event" && doneNow > doneBefore)) break;
    }
    return { ended };
  }
  return { run };
})();
if (typeof module !== "undefined") module.exports = CSSimRun;
