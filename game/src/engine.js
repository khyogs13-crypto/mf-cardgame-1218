// ASHLEDGER duel engine: pure rules, no DOM. The twist lives here —
// burning a card from your hand buys ember, but the ash mends the Keeper
// you are trying to kill (+2 shield per burn). Spend your hand, or feed
// your enemy: every turn asks it again.

import { buildDeck, seededRng, shuffle, KEEPERS, RELICS } from './cards.js';

export const PLAYER_MAX_HP = 38;
export const HAND_SIZE = 5;
export const MAX_BURNS_PER_TURN = 2;
export const BURN_EMBER = 2;
export const BURN_ASH_SHIELD = 2;

function makeSide(name, hp) {
  return {
    name, hp, maxHp: hp, shield: 0, poison: 0, weak: 0,
    ember: 0, maxEmber: 3, hand: [], deck: [], discard: [],
    suitsPlayedThisTurn: [], burnsThisTurn: 0,
  };
}

export function newRun(mode = 'ladder', seed = Date.now() % 100000) {
  return {
    mode, seed, rng: seededRng(seed),
    keeperIndex: mode === 'quick' ? 1 : 0,
    endlessRound: 0, relics: [], score: 0, duelsWon: 0,
    phase: 'title', duel: null, log: [], stats: { played: 0, burned: 0, harmonies: 0, damageDealt: 0 },
  };
}

export function currentKeeper(run) {
  const base = KEEPERS[Math.min(run.keeperIndex, KEEPERS.length - 1)];
  if (run.mode !== 'endless' || run.endlessRound === 0) return base;
  const lap = run.endlessRound;
  return { ...base, name: `${base.name} +${lap}`, hp: base.hp + lap * 8, powerBonus: base.powerBonus + lap };
}

export function hasRelic(run, id) { return run.relics.includes(id); }

export function startDuel(run) {
  const keeper = currentKeeper(run);
  const player = makeSide('You', PLAYER_MAX_HP + (hasRelic(run, 'cinderheart') ? 8 : 0));
  const foe = makeSide(keeper.name, keeper.hp);
  player.deck = buildDeck(run.rng, 0);
  foe.deck = buildDeck(run.rng, keeper.powerBonus);
  if (hasRelic(run, 'saltward')) player.shield = 8;
  run.duel = {
    keeper, player, foe, turn: 1, active: 'player',
    intent: null, intentCountered: false, lastPlayed: [], banner: null, over: null,
  };
  drawCards(run, player, HAND_SIZE);
  drawCards(run, foe, HAND_SIZE);
  beginTurn(run, 'player');
  run.phase = 'duel';
  pushLog(run, `${keeper.name}, ${keeper.title}, opens the ledger.`);
  return run.duel;
}

export function pushLog(run, text) {
  run.log.unshift(text);
  run.log = run.log.slice(0, 6);
}

export function drawCards(run, side, count) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (side.deck.length === 0) {
      side.deck = shuffle(side.discard, run.rng);
      side.discard = [];
    }
    if (side.deck.length === 0) break;
    const card = side.deck.pop();
    side.hand.push(card);
    drawn.push(card);
  }
  return drawn;
}

function beginTurn(run, who) {
  const duel = run.duel;
  const side = duel[who];
  duel.active = who;
  side.suitsPlayedThisTurn = [];
  side.burnsThisTurn = 0;
  // The challenger writes first and hotter: +1 ember over the Keeper's curve.
  side.maxEmber = who === 'player'
    ? Math.min(4 + duel.turn - 1, 8)
    : Math.min(3 + duel.turn - 1, 7) + duel.keeper.emberBonus;
  side.ember = side.maxEmber;
  const events = [];
  if (side.poison > 0) {
    const tick = side.poison + (who === 'foe' && hasRelic(run, 'briarcrown') ? 1 : 0);
    events.push(dealDamage(run, who, tick, 'poison'));
    side.poison = Math.max(0, side.poison - 1);
  }
  if (duel.turn > 1) { // neither side draws on the opening turn; hands start even
    const draws = who === 'player' ? (hasRelic(run, 'longledger') ? 3 : 2) : 1;
    drawCards(run, side, draws);
  }
  if (who === 'player') rollIntent(run);
  checkDuelEnd(run);
  return events;
}

/** The Keeper's forecast: readable, and counterable by matching its suit. */
export function rollIntent(run) {
  const duel = run.duel;
  const affordable = duel.foe.hand.filter((c) => c.cost <= duel.foe.maxEmber + 2);
  const pool = affordable.length ? affordable : duel.foe.hand;
  const pick = pool[Math.floor(run.rng() * pool.length)] || null;
  duel.intent = pick ? { suit: pick.suit, form: pick.form, name: pick.name, power: pick.power } : null;
  duel.intentCountered = false;
}

export function dealDamage(run, targetWho, amount, source = 'hit') {
  const side = run.duel[targetWho];
  let left = Math.max(0, Math.round(amount));
  const absorbed = Math.min(side.shield, left);
  side.shield -= absorbed;
  left -= absorbed;
  side.hp = Math.max(0, side.hp - left);
  if (targetWho === 'foe' && source !== 'poison') run.stats.damageDealt += left;
  return { type: 'damage', target: targetWho, amount: left, absorbed, source };
}

function heal(side, amount) {
  const before = side.hp;
  side.hp = Math.min(side.maxHp, side.hp + amount);
  return side.hp - before;
}

/**
 * Play a card from a side's hand. Returns animation events for the renderer:
 * damage, shield, heal, poison, harmony, counter, banner text.
 */
export function playCard(run, who, uid) {
  const duel = run.duel;
  const side = duel[who];
  const foeWho = who === 'player' ? 'foe' : 'player';
  const foe = duel[foeWho];
  const index = side.hand.findIndex((c) => c.uid === uid);
  if (index < 0 || duel.over) return [];
  const card = side.hand[index];
  if (card.cost > side.ember) return [{ type: 'denied', uid }];
  side.hand.splice(index, 1);
  side.ember -= card.cost;
  side.discard.push(card);
  duel.lastPlayed = [{ who, card }];
  const events = [{ type: 'played', who, card }];
  let power = card.power;
  if (side.weak > 0 && (card.form === 'striker' || card.form === 'pyre' || card.form === 'hex')) {
    power = Math.max(1, power - side.weak);
    events.push({ type: 'weakened', who, amount: side.weak });
    side.weak = 0;
  }
  if (who === 'foe' && duel.intentCountered && duel.intent && card.suit === duel.intent.suit) {
    power = Math.ceil(power / 2);
    events.push({ type: 'countered', who });
  }

  if (card.form === 'striker') events.push(dealDamage(run, foeWho, power));
  if (card.form === 'pyre') {
    events.push(dealDamage(run, foeWho, power));
    events.push(dealDamage(run, who, 2, 'pyre-cost'));
  }
  if (card.form === 'warden') { side.shield += power; events.push({ type: 'shield', who, amount: power }); }
  if (card.form === 'hex') {
    events.push(dealDamage(run, foeWho, power));
    events.push({ type: 'heal', who, amount: heal(side, Math.ceil(power / 2)) });
  }
  if (card.form === 'surge') {
    side.ember += power;
    drawCards(run, side, 1);
    events.push({ type: 'surge', who, amount: power });
  }
  if (card.form === 'snare') {
    foe.weak += power;
    foe.poison += 2;
    events.push({ type: 'snare', target: foeWho, amount: power });
  }

  // Suit rider: every card also does its suit's small thing.
  if (card.suit === 'ember') events.push(dealDamage(run, foeWho, 1, 'rider'));
  if (card.suit === 'tide') { drawCards(run, side, 1); events.push({ type: 'draw', who }); }
  if (card.suit === 'thorn') { foe.poison += 2; events.push({ type: 'poison', target: foeWho, amount: 2 }); }
  if (card.suit === 'stone') { side.shield += 4; events.push({ type: 'shield', who, amount: 4 }); }

  // Suit Harmony: the 2nd card of a suit in a turn strikes, the 3rd sings.
  side.suitsPlayedThisTurn.push(card.suit);
  const sameSuit = side.suitsPlayedThisTurn.filter((s) => s === card.suit).length;
  if (sameSuit === 2 || sameSuit === 3) {
    const bonus = (sameSuit === 2 ? 2 : 4) + (who === 'player' && hasRelic(run, 'choirbell') ? 3 : 0);
    events.push(dealDamage(run, foeWho, bonus, 'harmony'));
    events.push({ type: 'harmony', who, count: sameSuit, amount: bonus });
    if (who === 'player') { run.stats.harmonies++; run.score += bonus * 10; }
    if (sameSuit === 3) drawCards(run, side, 1);
  }

  // Counterplay: matching the forecast suit halves the Keeper's intent.
  if (who === 'player' && duel.intent && card.suit === duel.intent.suit && !duel.intentCountered) {
    duel.intentCountered = true;
    events.push({ type: 'counter', suit: card.suit });
    run.score += 25;
  }
  if (who === 'player') { run.stats.played++; run.score += card.cost * 5; }
  checkDuelEnd(run);
  return events;
}

/** THE TWIST: burn a hand card for ember; the ash shields the Keeper. */
export function burnCard(run, uid) {
  const duel = run.duel;
  const player = duel.player;
  const index = player.hand.findIndex((c) => c.uid === uid);
  if (index < 0 || duel.over || duel.active !== 'player') return [];
  if (player.burnsThisTurn >= MAX_BURNS_PER_TURN) return [{ type: 'denied', uid }];
  const [card] = player.hand.splice(index, 1);
  player.discard.push(card);
  player.burnsThisTurn++;
  const gained = hasRelic(run, 'ashsieve') ? 3 : BURN_EMBER;
  player.ember += gained;
  duel.foe.shield += BURN_ASH_SHIELD;
  run.stats.burned++;
  pushLog(run, `You burn ${card.name} for ${gained} ember. Ash mends ${duel.keeper.name}: +${BURN_ASH_SHIELD} shield.`);
  return [
    { type: 'burned', card, gained },
    { type: 'ash-shield', target: 'foe', amount: BURN_ASH_SHIELD },
  ];
}

export function endPlayerTurn(run) {
  if (run.duel.over) return [];
  pushLog(run, 'You close your hand. The Keeper writes.');
  return beginTurn(run, 'foe');
}

export function endFoeTurn(run) {
  if (run.duel.over) return [];
  run.duel.turn++;
  return beginTurn(run, 'player');
}

/** Keeper brain: lethal first, mend when hurt, guard the forecast, else hit. */
export function chooseKeeperCard(run) {
  const duel = run.duel;
  const foe = duel.foe;
  const player = duel.player;
  const affordable = foe.hand.filter((c) => c.cost <= foe.ember);
  if (!affordable.length) return null;
  const score = (card) => {
    let s = card.power;
    if ((card.form === 'striker' || card.form === 'pyre') && card.power >= player.hp + player.shield) s += 100;
    if (card.form === 'hex' && foe.hp < foe.maxHp * 0.5) s += 6;
    if (card.form === 'warden' && foe.hp < foe.maxHp * 0.4) s += 5;
    if (card.form === 'warden' && foe.shield > 8) s -= 4;
    if (card.form === 'surge' && foe.hand.length <= 2) s += 4;
    if (foe.suitsPlayedThisTurn.includes(card.suit)) s += 3; // chase Harmony
    if (duel.intent && card.suit === duel.intent.suit && !duel.intentCountered) s += 2;
    return s + run.rng() * 1.5;
  };
  return affordable.sort((a, b) => score(b) - score(a))[0];
}

export function checkDuelEnd(run) {
  const duel = run.duel;
  if (!duel || duel.over) return duel?.over;
  if (duel.foe.hp <= 0) {
    duel.over = 'won';
    run.duelsWon++;
    run.score += 200 + duel.player.hp * 10;
  } else if (duel.player.hp <= 0) {
    duel.over = 'lost';
  }
  return duel.over;
}

/** After a won duel: relic draft, next keeper, or the run is complete. */
export function advanceAfterWin(run) {
  if (run.mode === 'quick') { run.phase = 'victory'; return 'victory'; }
  if (run.mode === 'ladder' && run.keeperIndex >= KEEPERS.length - 1) {
    run.phase = 'victory';
    return 'victory';
  }
  run.phase = 'relic';
  return 'relic';
}

export function relicChoices(run) {
  const pool = RELICS.filter((r) => !run.relics.includes(r.id));
  return shuffle(pool, run.rng).slice(0, 3);
}

export function takeRelic(run, relicId) {
  if (relicId && !run.relics.includes(relicId)) run.relics.push(relicId);
  run.keeperIndex++;
  if (run.mode === 'endless' && run.keeperIndex >= KEEPERS.length) {
    run.keeperIndex = 0;
    run.endlessRound++;
  }
  startDuel(run);
  if (hasRelic(run, 'cinderheart')) run.duel.player.hp = run.duel.player.maxHp;
  return run.duel;
}
