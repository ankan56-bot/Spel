/* Budrutans slump i webbläsaren: två workers kör budmotorn på slumpade händer (js/budsamp-core.js, js/budsamp-worker.js).
   BudSamp.get(calls, dealer, k) ger det som stickprovet visar om varje plats senaste bud bland de k första: {plats: {len:[[min,max]×4]}} eller null.
   Det som inte är klart ännu räknas i bakgrunden, och rutan ritas om när det kommer. Går något fel visar rutan bara det buden direkt säger.
   Stäng av för jämförelse: lägg ?samp=0 efter adressen. */
(function (root) {
  if (typeof window === "undefined") return;
  const SEATS = ["N", "E", "S", "W"], PER = 40, MAXCACHE = 600;
  const cache = new Map(), pend = new Map(), queue = [];
  let workers = null, broken = /[?&]samp=0/.test(location.search), busy = false, nextId = 1;
  const keyOf = (calls, dealer, j) => dealer + "|" + calls.slice(0, j + 1).join(" ");

  function start() {
    if (workers || broken) return;
    try { workers = [0, 1].map(() => { const w = new Worker("./js/budsamp-worker.js?v=2026-12-18s"); w.addEventListener("error", () => { broken = true; queue.length = 0; pend.clear(); redraw(); }); return w; }); }
    catch (e) { broken = true; }
  }
  function redraw() { setTimeout(() => { try { if (root.BudRuta && root.BudRuta.render) root.BudRuta.render(); } catch (e) { /* rutan får klara sig */ } }, 0); }
  function runJob(job) {
    return new Promise((resolve, reject) => {
      const id = nextId++, acc = new Array(root.BudSampCore.SHAPES.length).fill(0); let left = workers.length;
      workers.forEach((w, part) => {
        const on = (e) => {
          if (e.data.id !== id) return; w.removeEventListener("message", on);
          if (e.data.error) { reject(new Error(e.data.error)); return; }
          e.data.acc.forEach((x, n) => { acc[n] += x; });
          if (--left === 0) resolve(acc);
        };
        w.addEventListener("message", on);
        w.postMessage({ id, calls: job.calls, dealer: job.dealer, k: job.j, per: PER, seed: 77 + part * 7919, part, parts: workers.length });
      });
    });
  }
  async function pump() {
    if (busy || broken) return; busy = true;
    while (queue.length && !broken) {
      const job = queue.shift();
      try {
        const sum = root.BudSampCore.shapeSummary(await runJob(job), PER);
        cache.set(job.key, sum.share > 0 ? { len: sum.len.map((o) => [o.min, o.max]) } : null);
        if (cache.size > MAXCACHE) cache.delete(cache.keys().next().value);
      } catch (e) { cache.set(job.key, null); }
      pend.delete(job.key); redraw();
    }
    busy = false;
  }
  function get(calls, dealer, k) {
    if (broken || !root.Worker || !root.BudSampCore) return null;
    const extra = {}; let any = false;
    for (let j = k - 1; j >= Math.max(0, k - 4); j--) {
      const key = keyOf(calls, dealer, j), seat = SEATS[(SEATS.indexOf(dealer) + j) & 3], v = cache.get(key);
      if (v) { extra[seat] = v; any = true; }
      else if (v === undefined && !pend.has(key)) { start(); pend.set(key, 1); queue.push({ key, calls: calls.slice(0, j + 1), dealer, j }); }
    }
    pump();
    return any ? extra : null;
  }
  root.BudSamp = { get, pending: () => !broken && pend.size > 0 };
})(window);
