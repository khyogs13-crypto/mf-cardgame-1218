// ASHLEDGER card catalogue: 4 suits x 6 forms = 24 unique cards, plus the
// 6 relics, the 4 Ledger Keepers and the 3 modes. Every count the game
// advertises is counted from these tables, never typed twice.

export const SUITS = [
  { id: 'ember', name: 'Ember', glyph: '▲', color: '#e4572e', deep: '#7a2410', rider: '+1 damage' },
  { id: 'tide', name: 'Tide', glyph: '●', color: '#2e86ab', deep: '#123c52', rider: 'draw 1 card' },
  { id: 'thorn', name: 'Thorn', glyph: '✦', color: '#5da653', deep: '#234d1e', rider: '2 poison' },
  { id: 'stone', name: 'Stone', glyph: '■', color: '#d9a441', deep: '#6b4a12', rider: '+4 shield' },
];

export const FORMS = [
  { id: 'striker', name: 'Striker', icon: '⚔', cost: 2, power: 4, verb: 'Deal', tail: 'damage' },
  { id: 'warden', name: 'Warden', icon: '⛨', cost: 1, power: 6, verb: 'Gain', tail: 'shield' },
  { id: 'hex', name: 'Hex', icon: '☾', cost: 3, power: 3, verb: 'Drain', tail: 'life' },
  { id: 'surge', name: 'Surge', icon: '↯', cost: 0, power: 2, verb: 'Gain', tail: 'ember' },
  { id: 'snare', name: 'Snare', icon: '⌘', cost: 1, power: 3, verb: 'Weaken foe by', tail: '' },
  { id: 'pyre', name: 'Pyre', icon: '♨', cost: 4, power: 7, verb: 'Deal', tail: 'damage, take 2' },
];

export const RELICS = [
  { id: 'cinderheart', name: 'Cinderheart', icon: '♥', text: '+8 max life, heal 8 now' },
  { id: 'ashsieve', name: 'Ash Sieve', icon: '≋', text: 'Burning a card gives +3 ember, not +2' },
  { id: 'choirbell', name: 'Choir Bell', icon: '♪', text: 'Suit Harmony hits for +3 more' },
  { id: 'saltward', name: 'Salt Ward', icon: '⬟', text: 'Start every duel with 8 shield' },
  { id: 'longledger', name: 'Long Ledger', icon: '☰', text: 'Draw 3 cards each turn, not 2' },
  { id: 'briarcrown', name: 'Briar Crown', icon: '♛', text: 'Your poison ticks for +1 more' },
];

export const KEEPERS = [
  { name: 'Marrow', title: 'Keeper of Small Debts', hp: 30, emberBonus: 0, powerBonus: 0, hue: '#8a6d3b', taunt: 'Every ash remembers who lit it.' },
  { name: 'Vesper', title: 'Keeper of the Tide Ledger', hp: 36, emberBonus: 0, powerBonus: 0, hue: '#2e86ab', taunt: 'You burn. I collect. That is the tide.' },
  { name: 'Threnody', title: 'Keeper of Thorn Accounts', hp: 42, emberBonus: 0, powerBonus: 1, hue: '#5da653', taunt: 'Sign here. Bleed there. Balanced.' },
  { name: 'The Auditor', title: 'Keeper of the Final Ledger', hp: 50, emberBonus: 1, powerBonus: 1, hue: '#e4572e', taunt: 'Your hand is my hand. Read the fine print.' },
];

export const MODES = [
  { id: 'ladder', name: 'Ledger Ladder', text: 'Beat all 4 Keepers, draft a relic after each' },
  { id: 'quick', name: 'Quick Duel', text: 'One duel against Vesper, no relics' },
  { id: 'endless', name: 'Endless Audit', text: 'Keepers return stronger until you fall' },
];

export function suitById(id) { return SUITS.find((s) => s.id === id); }
export function formById(id) { return FORMS.find((f) => f.id === id); }

/** One card: a suit wearing a form. Power bends a little by suit. */
export function makeCard(suitId, formId, powerBonus = 0) {
  const suit = suitById(suitId);
  const form = formById(formId);
  const power = form.power + powerBonus + (suitId === 'ember' && form.id === 'striker' ? 1 : 0);
  return {
    uid: `${suitId}-${formId}-${Math.random().toString(36).slice(2, 8)}`,
    suit: suitId,
    form: formId,
    name: `${suit.name} ${form.name}`,
    cost: form.cost,
    power,
    effect: `${form.verb} ${power} ${form.tail}`.trim(),
    rider: `${suit.glyph} ${suit.rider}`,
  };
}

/** The full 24-card deck: every suit in every form, shuffled by rng. */
export function buildDeck(rng, powerBonus = 0) {
  const deck = [];
  for (const suit of SUITS) for (const form of FORMS) deck.push(makeCard(suit.id, form.id, powerBonus));
  return shuffle(deck, rng);
}

export function shuffle(cards, rng) {
  const out = cards.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Deterministic rng so a seed always deals the same duel (screenshots, daily). */
export function seededRng(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const CONTENT_COUNTS = {
  cards: SUITS.length * FORMS.length,
  suits: SUITS.length,
  forms: FORMS.length,
  relics: RELICS.length,
  keepers: KEEPERS.length,
  modes: MODES.length,
};
