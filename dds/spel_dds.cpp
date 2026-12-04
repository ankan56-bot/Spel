/*
   Spel – gränssnitt mot DDS 3.1 (Bo Haglund, Søren Hein, Martin Nygren m.fl.).
   Kompileras till WebAssembly (se build.sh) och körs i en Web Worker.

   Konventioner (samma som i js/engine.js):
     platser 0=N 1=E 2=S 3=W
     färger  0=S 1=H 2=D 3=C, trumf 4 = sang
     valörer 0..12 (2..A); internt i DDS är valör r bit r+2

   Endast en tråd: inga pthreads, så sidan fungerar på GitHub Pages utan
   särskilda HTTP-huvuden. En enda SolverContext används hela tiden så att
   transpositionstabellen återanvänds mellan dragen i samma giv (DDS nollställer
   den själv när given eller trumfen byts).
*/

#include <cstring>

#include <api/dds.h>
#include <api/solve_board.hpp>

#if defined(__EMSCRIPTEN__)
#include <emscripten.h>
#else
#define EMSCRIPTEN_KEEPALIVE
#endif

namespace {

auto context() -> SolverContext&
{
  static SolverContext ctx(SolverConfig{
      .tt_kind_ = TTKind::Small,
      .tt_mem_default_mb_ = THREADMEM_SMALL_DEF_MB,
      .tt_mem_maximum_mb_ = THREADMEM_SMALL_MAX_MB,
  });
  return ctx;
}

// masks[plats*4+färg] med bit r för valör r (0..12) -> DDS-format (bit r+2)
void fill_hands(const int* masks, Deal& dl)
{
  for (int h = 0; h < DDS_HANDS; ++h)
    for (int s = 0; s < DDS_SUITS; ++s)
      dl.remainCards[h][s] = static_cast<unsigned>(masks[h * 4 + s] & 0x1fff) << 2;
}

auto equals_has(int equals, int dds_rank) -> bool
{
  return dds_rank >= 2 && dds_rank <= 14 && ((static_cast<unsigned>(equals) >> dds_rank) & 1u) != 0;
}

}  // namespace

extern "C" {

// Löser en ställning.
//   trump: 0..3 färg, 4 sang
//   leader: den som spelade ut till det pågående sticket (eller ska spela ut)
//   trick: n_trick kort (0..3) som redan ligger i sticket, som par (färg, valör)
//   masks: 16 heltal, korten som finns kvar på hand (utan korten i sticket)
//   out:   out[0] = antal kort k, sedan k tripplar (färg, valör, stick)
//          "stick" = antal av de återstående sticken (inkl. det pågående)
//          som sidan vid draget tar om kortet spelas och alla sedan spelar optimalt.
// Returnerar 1 om allt gick bra, annars en DDS-felkod (negativ).
EMSCRIPTEN_KEEPALIVE
auto spel_dds_solve(int trump, int leader, int n_trick, const int* trick, const int* masks, int* out) -> int
{
  if (masks == nullptr || out == nullptr || trump < 0 || trump > 4 || leader < 0 || leader > 3 ||
      n_trick < 0 || n_trick > 3)
    return RETURN_UNKNOWN_FAULT;

  Deal dl{};
  dl.trump = trump;
  dl.first = leader;
  for (int i = 0; i < 3; ++i) {
    dl.currentTrickSuit[i] = i < n_trick ? trick[2 * i] : 0;
    dl.currentTrickRank[i] = i < n_trick ? trick[2 * i + 1] + 2 : 0;
  }
  fill_hands(masks, dl);

  FutureTricks fut{};
  // solutions=3: alla kort med sina värden; mode=1: sök även om bara ett kort är lagligt
  const int res = solve_board(context(), dl, -1, 3, 1, &fut);
  if (res != RETURN_NO_FAULT) return res;

  int n = 0;
  for (int i = 0; i < fut.cards && n < 13; ++i) {
    const int suit = fut.suit[i], top = fut.rank[i], score = fut.score[i];
    out[1 + 3 * n] = suit; out[2 + 3 * n] = top - 2; out[3 + 3 * n] = score; ++n;
    for (int r = 2; r < top && n < 13; ++r) {
      if (!equals_has(fut.equals[i], r)) continue;
      out[1 + 3 * n] = suit; out[2 + 3 * n] = r - 2; out[3 + 3 * n] = score; ++n;
    }
  }
  out[0] = n;
  return RETURN_NO_FAULT;
}

// Antal stick som sidan som spelar ut (leader) tar från en ställning med hela stick.
// Snabbare än spel_dds_solve (solutions=1). Används för dubbeldummytabellen.
EMSCRIPTEN_KEEPALIVE
auto spel_dds_tricks(int trump, int leader, const int* masks) -> int
{
  if (masks == nullptr || trump < 0 || trump > 4 || leader < 0 || leader > 3) return RETURN_UNKNOWN_FAULT;
  Deal dl{};
  dl.trump = trump;
  dl.first = leader;
  fill_hands(masks, dl);
  FutureTricks fut{};
  const int res = solve_board(context(), dl, -1, 1, 1, &fut);
  if (res != RETURN_NO_FAULT) return res;
  return fut.score[0];
}

// Hela dubbeldummytabellen: out[trumf*4 + spelförare] = spelförarens sidas stick.
// trumf 0..4 = S H D C NT, spelförare 0..3 = N E S W.
EMSCRIPTEN_KEEPALIVE
auto spel_dds_table(const int* masks, int* out) -> int
{
  if (masks == nullptr || out == nullptr) return RETURN_UNKNOWN_FAULT;
  for (int tr = 0; tr < DDS_STRAINS; ++tr) {
    for (int decl = 0; decl < DDS_HANDS; ++decl) {
      const int r = spel_dds_tricks(tr, (decl + 1) & 3, masks);
      if (r < 0) return r;
      out[tr * 4 + decl] = 13 - r;
    }
  }
  return RETURN_NO_FAULT;
}

}  // extern "C"
