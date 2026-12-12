// The three charts of the atlas, each harder for a stated reason: a bigger
// maze, more rune keys to gather, and more wardens walking the halls.

export const LEVELS = [
  {
    name: 'Chart I — The Margins',
    cols: 15, rows: 11, keys: 2, wardens: 1, flares: 2, oil: 2,
    parSeconds: 100, wardenSpeed: 62,
    briefing: 'Two ember-runes. One warden. Learn the ink.',
  },
  {
    name: 'Chart II — The Folded Halls',
    cols: 21, rows: 15, keys: 3, wardens: 2, flares: 3, oil: 3,
    parSeconds: 170, wardenSpeed: 74,
    briefing: 'The halls fold back on themselves. Trust the atlas.',
  },
  {
    name: 'Chart III — Heart of the Atlas',
    cols: 27, rows: 19, keys: 4, wardens: 3, flares: 4, oil: 4,
    parSeconds: 260, wardenSpeed: 86,
    briefing: 'Four runes, three wardens, one way out. Chart it all.',
  },
];

export function rankForScore(score) {
  if (score >= 5200) return 'Master Cartographer';
  if (score >= 4200) return 'Atlas Keeper';
  if (score >= 3200) return 'Wayfinder';
  if (score >= 2200) return 'Ink Runner';
  return 'Margin Scribbler';
}
