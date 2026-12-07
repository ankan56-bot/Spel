/* Gemensamt objekt för budmotorns delar (bas, noder, slam, malval, stord, mothand). */
(function (root) {
  const B = {};
  if (typeof module !== "undefined" && module.exports) module.exports = B; else root.BidDelar = root.BidDelar || B;
})(typeof self !== "undefined" ? self : this);
