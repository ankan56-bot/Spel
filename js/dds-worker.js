/* Web Worker för dubbeldummy. Använder DDS (WebAssembly) om den går att ladda,
   annars den gamla JS-lösaren i js/dds.js.
   Meddelanden in:  {id, kind:"solve", hands, trump, trick, turn}
                    {id, kind:"tricks", hands, trump, leader}
//                    {id, kind:"analyse", deal, contract, declarer, history, opts} – spelanalysen (js/play-analysis.js):
//                      ut {id, progress:[klara, totalt]} och {id, partial} (steg 1) under tiden och sist {id, result}.
                    {id, kind:"single", st, opts}  – ärlig dator (js/single-dummy.js): ut {id, cards, samples, engine}.
                      Med den långsamma JS-lösaren blir det i stället vanlig dubbeldummy (cards = de optimala korten).
   Meddelanden ut:  {id, value, optimal?, engine:"dds"|"js"} eller {id, error} */
const V = (self.location.search.match(/[?&]v=([^&]*)/) || [])[1] || "";
const q = V ? "?v=" + V : "";
let solver = null, engine = "js";
try { importScripts(...["core", "delar", "bas", "noder", "slam", "malval", "stord", "mothand", "ostord"].map((f) => "./bid/" + f + ".js" + q)); } catch (e) { console.warn("Budmotorn kunde inte laddas – den ärliga datorn använder bara öppningsbuden.", e && e.message); }
try { importScripts("./engine.js" + q, "./play-rules.js" + q, "./single-dummy.js" + q, "./play-analysis.js" + q); } catch (e) { console.warn("js/single-dummy.js kunde inte laddas – bara dubbeldummy.", e && e.message); }

const ready = (async () => {
  try {
    importScripts("../dds/dist/spel_dds.js" + q, "./dds-wasm.js" + q);
    const M = await createSpelDds({ locateFile: (p) => new URL("../dds/dist/" + p + q, self.location.href).href });
    solver = wrapSpelDds(M);
    engine = "dds";
  } catch (e) {
    importScripts("./dds.js" + q);
    const js = createSolver();
    solver = {
      solve: (h, t, tr, turn) => js.solve(h, t, tr, turn),
      tricksNS: (h, t, leader) => js.solve(h, t, [], leader).value,
    };
    engine = "js";
    console.warn("DDS (WebAssembly) kunde inte laddas – använder JS-lösaren.", e && e.message);
  }
})();

self.onmessage = async (e) => {
  const m = e.data;
  await ready;
  try {
    if (m.kind === "tricks") postMessage({ id: m.id, value: solver.tricksNS(m.hands, m.trump, m.leader), engine });
    else if (m.kind === "analyse") {
      if (engine !== "dds" || typeof PlayAnalysis === "undefined") throw new Error("analysen kräver DDS");
      const opts = Object.assign({}, m.opts, { onProgress: (k, n) => postMessage({ id: m.id, progress: [k, n] }),
        onPartial: (partial) => postMessage({ id: m.id, partial }) });
      postMessage({ id: m.id, result: PlayAnalysis.analyse(solver, m.deal, m.contract, m.declarer, m.history, opts), engine });
    }
    else if (m.kind === "single") {
      const st = m.st;
      if (engine === "dds" && typeof SingleDummy !== "undefined") {
        const r = SingleDummy.decide(solver, st, m.opts);
        postMessage({ id: m.id, cards: r ? r.cards : null, samples: r ? r.samples : 0, stats: r && m.full ? r.stats : undefined, engine });
      } else {
        const r = solver.solve(st.hands, st.trump, st.trick || [], st.turn);
        postMessage({ id: m.id, cards: r.optimal, samples: 0, engine });
      }
    }
    else {
      const r = solver.solve(m.hands, m.trump, m.trick || [], m.turn);
      postMessage({ id: m.id, value: r.value, optimal: r.optimal, engine });
    }
  } catch (err) {
    postMessage({ id: m.id, error: String((err && err.message) || err) });
  }
};
