// The Calculation jobs as a person would write them (`HIGH_LEVEL` in highLevel.ts), in C++ and in Python.

import type { HighLevel } from './types';

export const MATHS_HIGH_LEVEL: Record<string, HighLevel> = {
  loan: {
    cpp: `// cli.loan: a month adds the interest and takes the payment
int loan(float owed, float yearly, float pay, int months) {
    float rate = yearly / 1200 + 1;           // div, add
    for (int i = 0; i < months; i++)
        owed = owed * rate - pay;             // mul, sub: in the coprocessor, or 100 instructions without one
    return (int)owed;                         // the whole part, then print_dec
}`,
    python: `# cli.loan: a month adds the interest and takes the payment
def loan(owed, yearly, pay, months):
    rate = yearly / 1200 + 1              # div, add
    for _ in range(months):
        owed = owed * rate - pay          # mul, sub: in the coprocessor, or 100 instructions without one
    return int(owed)                      # the whole part, then print_dec`,
  },
  wave: {
    cpp: `// cli.wave: a sine wave, each point from the two before it
extern volatile uint8_t display[16][64];     // memory-mapped text display
void wave(float c, float last, float now, int dots, int row, int col) {
    const char ink[] = "_,.-=*^";             // low to high
    for (int d = 0; d < dots; d++) {
        float next = c * now - last;          // mul, sub
        last = now;
        now = next;
        display[row][col + d] = ink[(int)now + 3];   // the whole part
    }
}`,
    python: `# cli.wave: a sine wave, each point from the two before it
def wave(display, c, last, now, dots, row, col):
    ink = "_,.-=*^"                       # low to high
    for d in range(dots):
        last, now = now, c * now - last   # mul, sub
        display[row][col + d] = ink[int(now) + 3]  # the whole part`,
  },
  orbit: {
    cpp: `// cli.orbit: a planet around a star, in small steps
int orbit(float speed, float dt, int steps) {
    float x = 1, y = 0, vx = 0, vy = speed, w = 1;   // w is 1 / distance
    for (int i = 0; i < steps; i++) {
        float r2 = x * x + y * y;
        w = w * (1.5f - r2 * 0.5f * w * w);   // one round of Newton's method
        float pull = w / r2 * dt;             // div
        vx -= x * pull;  x += vx * dt;
        vy -= y * pull;  y += vy * dt;
    }
    return (int)(100 / w);
}`,
    python: `# cli.orbit: a planet around a star, in small steps
def orbit(speed, dt, steps):
    x, y, vx, vy, w = 1, 0, 0, speed, 1   # w is 1 / distance
    for _ in range(steps):
        r2 = x * x + y * y
        w = w * (1.5 - r2 * 0.5 * w * w)  # one round of Newton's method
        pull = w / r2 * dt                # div
        vx -= x * pull; x += vx * dt
        vy -= y * pull; y += vy * dt
    return int(100 / w)`,
  },
};
