// Numbers shared by the fight simulation and the screens.
// The simulation works in whole "units" (SUB per pixel) so that two browsers
// given the same inputs always reach exactly the same fight.
export const SUB = 100;
export const STAGE_W = 760;          // px
export const MARGIN = 24;            // closest a fighter gets to the stage edge, px
export const MAX_GAP = 396;          // farthest the two fighters may be apart, px
export const GRAVITY = 62;           // units per frame per frame
export const FPS = 60;
export const ROUND_FRAMES = 99 * 60;
export const WINS_NEEDED = 2;

export const B = {
  L: 1, R: 2, U: 4, D: 8,
  LP: 16, HP: 32, LK: 64, HK: 128,
  BL: 256, SP: 512, SU: 1024
};
export const ATTACK_BITS = B.LP | B.HP | B.LK | B.HK;
