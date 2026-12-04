/* Web Worker för dubbeldummy. Använder DDS (WebAssembly) om den går att ladda,
   annars den gamla JS-lösaren i js/dds.js.
   Meddelanden in:  {id, kind:"solve", hands, trump, trick, turn}
                    {id, kind:"tricks", hands, trump, leader}
   Meddelanden ut:  {id, value, optimal?, engine:"dds"|"js"} eller {id, error} */
const V = (self.location.search.match(/[?&]v=([^&]*)/) || [])[1] || "";
const q = V ? "?v=" + V : "";
let solver = null, engine = "js";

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
    else {
      const r = solver.solve(m.hands, m.trump, m.trick || [], m.turn);
      postMessage({ id: m.id, value: r.value, optimal: r.optimal, engine });
    }
  } catch (err) {
    postMessage({ id: m.id, error: String((err && err.message) || err) });
  }
};
