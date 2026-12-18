/* Worker: kör budmotorn på slumpade händer (se js/budsamp-core.js). Laddar motorn själv. */
importScripts("bid/core.js", "bid/delar.js", "bid/bas.js", "bid/noder.js", "bid/slam.js", "bid/malval.js", "bid/stord.js", "bid/mothand.js", "bid/ostord.js", "budsamp-core.js");
self.onmessage = (e) => {
  const m = e.data;
  try { self.postMessage({ id: m.id, acc: self.BudSampCore.sampleShapes(self.BidOstord, m) }); } catch (err) { self.postMessage({ id: m.id, error: String(err && err.message || err) }); }
};
