// Testprogram (bara för utveckling): läser rader från stdin och skriver svar.
//   S trump leader n s0 r0 s1 r1 s2 r2 m0..m15  -> antal och tripplar
//   T m0..m15                                    -> 20 tal
//   R trump leader m0..m15                       -> stick för den som spelar ut
#include <cstdio>
#include <chrono>
extern "C" int spel_dds_solve(int, int, int, const int*, const int*, int*);
extern "C" int spel_dds_table(const int*, int*);
extern "C" int spel_dds_tricks(int, int, const int*);
int main() {
  char c;
  while (std::scanf(" %c", &c) == 1) {
    int m[16], out[40];
    auto t0 = std::chrono::steady_clock::now();
    if (c == 'S') {
      int tr, ld, n, t[6];
      if (std::scanf("%d %d %d", &tr, &ld, &n) != 3) return 1;
      for (int &x : t) if (std::scanf("%d", &x) != 1) return 1;
      for (int &x : m) if (std::scanf("%d", &x) != 1) return 1;
      int r = spel_dds_solve(tr, ld, n, t, m, out);
      if (r != 1) { std::printf("ERR %d\n", r); continue; }
      std::printf("%d", out[0]);
      for (int i = 0; i < out[0] * 3; ++i) std::printf(" %d", out[1 + i]);
    } else if (c == 'R') {
      int tr, ld;
      if (std::scanf("%d %d", &tr, &ld) != 2) return 1;
      for (int &x : m) if (std::scanf("%d", &x) != 1) return 1;
      std::printf("%d", spel_dds_tricks(tr, ld, m));
    } else {
      for (int &x : m) if (std::scanf("%d", &x) != 1) return 1;
      int r = spel_dds_table(m, out);
      if (r != 1) { std::printf("ERR %d\n", r); continue; }
      for (int i = 0; i < 20; ++i) std::printf("%d ", out[i]);
    }
    double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
    std::printf(" | %.1f\n", ms);
    std::fflush(stdout);
  }
}
