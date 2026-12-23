// "Play together": everyone in a town pitches in for a party, round after
// round. No DOM here, so scripts/check-story.mjs can prove each round is winnable.

export const PARTY = {
  maple: [
    { flower: 5, berries: 6, meal: 2 },
    { berries: 8, veg: 4, meal: 3 },
    { flower: 9, veg: 5, meal: 4 }
  ],
  harbor: [
    { shell: 6, fish: 4, meal: 2 },
    { flower: 5, wood: 6, meal: 3 },
    { shell: 9, fish: 6, meal: 4 }
  ],
  pine: [
    { wood: 6, mushroom: 5, soup: 2 },
    { berries: 8, flower: 5, veg: 3 },
    { wood: 9, mushroom: 7, soup: 3 }
  ]
};

export const REWARD = 40;
export const START_MONEY = 90;

export const PHRASES = ['Hi!', 'Over here!', 'Follow me', 'Need a hand?', 'Thank you!', 'Party time!', 'Meet at the shop', 'See you soon'];
export const EMOTES = [
  { id: 'wave', icon: '👋', label: 'Wave' },
  { id: 'cheer', icon: '🎉', label: 'Cheer' },
  { id: 'laugh', icon: '😂', label: 'Laugh' },
  { id: 'love', icon: '💛', label: 'Send love' },
  { id: 'dance', icon: '🎵', label: 'Dance' }
];

/* Where the town has got to, worked out from the shared counters alone, so
   every player (and anyone who joins late) sees the same round. There is one
   running total per item, because the server allows a room only a few. */
export function progress(mapId, shared) {
  const sets = PARTY[mapId];
  const total = item => Math.max(0, Math.floor(+shared[item] || 0));
  const cycle = {};
  for (const set of sets) for (const [item, n] of Object.entries(set)) cycle[item] = (cycle[item] || 0) + n;
  // Skip whole trips through the list at once, then walk the last one.
  const laps = Math.min(...Object.entries(cycle).map(([item, n]) => Math.floor(total(item) / n)));
  const used = {};
  for (const [item, n] of Object.entries(cycle)) used[item] = n * laps;
  for (let round = laps * sets.length; ; round++) {
    const goals = Object.entries(sets[round % sets.length]).map(([item, need]) => ({
      item, need, key: item, have: Math.max(0, Math.min(need, total(item) - (used[item] || 0)))
    }));
    if (goals.some(g => g.have < g.need)) return { round, goals };
    for (const g of goals) used[g.item] = (used[g.item] || 0) + g.need;
  }
}

/* What this player could hand over right now. */
export function offer(inv, prog) {
  return prog.goals
    .map(g => ({ key: g.key, item: g.item, n: Math.min(inv[g.item] || 0, g.need - g.have), need: g.need }))
    .filter(o => o.n > 0);
}

/* The next thing worth fetching: the goal you are furthest from being able to fill. */
export function wanted(inv, prog) {
  return prog.goals
    .filter(g => g.have + (inv[g.item] || 0) < g.need)
    .map(g => g.item);
}

/* Names are what other players see. The town server allows these letters only. */
export const cleanName = raw => String(raw || '').replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
