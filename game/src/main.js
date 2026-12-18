// ASHLEDGER boot and turn choreography. The engine decides, the renderer
// shows, fx makes it land. Keeper turns play out card by card with pauses
// so every choice can be read and countered next turn.
// Screenshot staging: ?shot=cover|title|win|loss&seed=N deals a real,
// deterministic table through the same code paths a player uses.

import { makeCard } from './cards.js';
import {
  newRun, startDuel, playCard, burnCard, endPlayerTurn, endFoeTurn,
  chooseKeeperCard, advanceAfterWin, relicChoices, takeRelic, pushLog,
} from './engine.js';
import { duelScreen, titleScreen, relicScreen, victoryScreen, defeatScreen } from './render.js';
import { bindInput } from './input.js';
import { startEmberField, floatText, sparkBurst, shakeTable, sfx, toggleMute, isMuted } from './fx.js';

const app = document.getElementById('app');
const fxLayer = document.getElementById('fx');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 1218;

let run = newRun('ladder', seed);
let ui = { burnMode: false, banner: null, muted: false, dealAnim: true };
let busy = false;
let bannerTimer = 0;

function announce(text) { status.textContent = text; }

function showBanner(text, kind = 'info', ms = 1600) {
  ui.banner = { text, kind };
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { ui.banner = null; render(); }, ms);
}

function render() {
  ui.muted = isMuted();
  if (run.phase === 'title') {
    const showcase = ['ember', 'tide', 'thorn', 'stone'].map((suit, i) =>
      makeCard(suit, ['striker', 'hex', 'snare', 'warden'][i]));
    app.innerHTML = titleScreen(run, ui, showcase);
  } else if (run.phase === 'relic') {
    app.innerHTML = relicScreen(run, relicChoicesCached);
  } else if (run.phase === 'victory') {
    app.innerHTML = victoryScreen(run);
  } else if (run.duel?.over === 'lost') {
    app.innerHTML = defeatScreen(run);
  } else {
    app.innerHTML = duelScreen(run, ui);
  }
  ui.dealAnim = false;
}

let relicChoicesCached = [];

function presentEvents(events, who) {
  for (const event of events) {
    if (event.type === 'damage' && event.amount > 0) {
      const y = event.target === 'foe' ? 18 : 78;
      floatText(fxLayer, `−${event.amount}`, event.source === 'harmony' ? 'harmony' : 'damage', 50, y);
      sparkBurst(fxLayer, 50, y, event.target === 'foe' ? '#ffb347' : '#ff6b6b');
      shakeTable(app, event.amount >= 8 ? 1.6 : 0.8);
      sfx.hit();
    }
    if (event.type === 'damage' && event.absorbed > 0) {
      floatText(fxLayer, `⛨ blocked ${event.absorbed}`, 'shield', 62, event.target === 'foe' ? 18 : 78);
      sfx.shield();
    }
    if (event.type === 'shield') floatText(fxLayer, `⛨ +${event.amount} shield`, 'shield', 38, who === 'player' ? 78 : 18);
    if (event.type === 'heal' && event.amount > 0) { floatText(fxLayer, `♥ +${event.amount}`, 'heal', 50, who === 'player' ? 74 : 22); sfx.heal(); }
    if (event.type === 'poison') floatText(fxLayer, `✦ poison +${event.amount}`, 'poison', 58, event.target === 'foe' ? 22 : 74);
    if (event.type === 'harmony') {
      showBanner(`SUIT HARMONY ×${event.count} — +${event.amount} damage`, 'harmony');
      sfx.harmony();
    }
    if (event.type === 'counter') showBanner('FORECAST COUNTERED — the blow is halved', 'counter');
    if (event.type === 'countered') showBanner('Your counter halves the Keeper\u2019s card', 'counter');
    if (event.type === 'burned') {
      floatText(fxLayer, `♨ +${event.gained} ember`, 'burn', 50, 66);
      sparkBurst(fxLayer, 50, 66, '#ff8c42', 18);
      sfx.burn();
    }
    if (event.type === 'ash-shield') floatText(fxLayer, `ash mends: ⛨ +${event.amount}`, 'ash', 50, 26);
    if (event.type === 'denied') { showBanner('Not enough ember — burn a card, or end the turn', 'denied', 1200); sfx.denied(); }
  }
}

function afterAction() {
  render();
  if (run.duel?.over === 'won') { sfx.win(); announce('Duel won. Claim your relic.'); }
  if (run.duel?.over === 'lost') { sfx.lose(); announce('You lose. The ledger collects.'); }
}

function playerPlays(uid) {
  if (busy || run.phase !== 'duel' || run.duel.active !== 'player' || run.duel.over) return;
  if (ui.burnMode) {
    ui.burnMode = false;
    const events = burnCard(run, uid);
    presentEvents(events, 'player');
    afterAction();
    return;
  }
  const card = run.duel.player.hand.find((c) => c.uid === uid);
  const events = playCard(run, 'player', uid);
  if (events.some((e) => e.type === 'played')) {
    sfx.play();
    pushLog(run, `You play ${card.name} (${card.effect.toLowerCase()}).`);
    announce(`You play ${card.name}. Keeper life ${run.duel.foe.hp}.`);
  }
  presentEvents(events, 'player');
  afterAction();
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function keeperTurn() {
  busy = true;
  render();
  await wait(650);
  presentEvents(endPlayerTurn(run), 'foe');
  render();
  await wait(500);
  for (let guard = 0; guard < 8 && !run.duel.over; guard++) {
    const card = chooseKeeperCard(run);
    if (!card) break;
    const events = playCard(run, 'foe', card.uid);
    pushLog(run, `${run.duel.keeper.name} plays ${card.name} (${card.effect.toLowerCase()}).`);
    announce(`${run.duel.keeper.name} plays ${card.name}. Your life ${run.duel.player.hp}.`);
    sfx.play();
    presentEvents(events, 'foe');
    render();
    await wait(850);
  }
  if (!run.duel.over) {
    presentEvents(endFoeTurn(run), 'player');
    ui.dealAnim = true;
    pushLog(run, `Turn ${run.duel.turn}. Forecast: ${run.duel.intent?.name ?? 'none'}.`);
  }
  busy = false;
  afterAction();
}

function startMode(mode) {
  run = newRun(mode, seed + Math.floor(Math.random() * 1000));
  startDuel(run);
  ui = { burnMode: false, banner: null, muted: isMuted(), dealAnim: true };
  showBanner(`${run.duel.keeper.name} opens the ledger — your move`, 'info', 1800);
  announce(`Duel against ${run.duel.keeper.name}. Play a card, burn one, or end your turn.`);
  render();
}

const handlers = {
  card: playerPlays,
  cardAt(index) {
    const card = run.duel?.player.hand[index];
    if (card) playerPlays(card.uid);
  },
  action(name, data) {
    if (name === 'start') startMode(data.mode || 'ladder');
    else if (name === 'restart') { run = newRun(run.mode, seed); startDuel(run); ui.dealAnim = true; render(); }
    else if (name === 'mute') { toggleMute(); render(); }
    else if (name === 'cancel') { ui.burnMode = false; render(); }
    else if (name === 'burn' && !busy && run.phase === 'duel' && !run.duel.over) {
      ui.burnMode = !ui.burnMode;
      if (ui.burnMode) showBanner('Choose a card to burn: +2 ember, ash shields the Keeper', 'burn', 2200);
      render();
    } else if (name === 'end' && !busy && run.phase === 'duel' && run.duel.active === 'player' && !run.duel.over) {
      ui.burnMode = false;
      keeperTurn();
    } else if (name === 'advance' && run.duel?.over === 'won') {
      const next = advanceAfterWin(run);
      if (next === 'relic') relicChoicesCached = relicChoices(run);
      if (next === 'victory') sfx.win();
      render();
    } else if (name === 'relic') {
      takeRelic(run, data.relic);
      ui.dealAnim = true;
      showBanner(`${run.duel.keeper.name} opens the next ledger`, 'info', 1800);
      render();
    }
  },
};

/** Deterministic table states for screenshots, dealt by the real engine. */
function stageShot(shot) {
  run = newRun('ladder', seed);
  startDuel(run);
  const duel = run.duel;
  if (shot === 'title') {
    run.phase = 'title';
    duel.turn = 3;
    duel.player.hp = 27; duel.foe.hp = 17; duel.foe.shield = 4; duel.foe.poison = 2;
    return;
  }
  if (shot === 'cover') {
    run.keeperIndex = 1;
    run.relics = ['choirbell', 'saltward'];
    startDuel(run);
    const d = run.duel;
    d.turn = 4;
    d.player.hp = 23; d.player.shield = 6; d.player.ember = 4; d.player.maxEmber = 6;
    d.foe.hp = 16; d.foe.shield = 2; d.foe.poison = 3;
    d.player.hand = [
      makeCard('ember', 'pyre'), makeCard('ember', 'striker'), makeCard('tide', 'hex'),
      makeCard('thorn', 'snare'), makeCard('stone', 'warden'),
    ];
    d.player.suitsPlayedThisTurn = ['ember', 'ember'];
    d.lastPlayed = [{ who: 'player', card: makeCard('ember', 'striker') }];
    d.intent = { suit: 'ember', form: 'pyre', name: 'Ember Pyre', power: 7 };
    d.intentCountered = false;
    run.score = 640;
    run.stats = { played: 11, burned: 3, harmonies: 2, damageDealt: 31 };
    run.log = [
      'You play Ember Striker (deal 5 damage). Suit Harmony strikes +5.',
      'You burn Stone Surge for 2 ember. Ash mends Vesper: +2 shield.',
      'Vesper plays Tide Warden (gain 6 shield).',
    ];
    ui.banner = { text: 'SUIT HARMONY ×2 — +5 damage', kind: 'harmony' };
    return;
  }
  if (shot === 'win') {
    run.phase = 'victory';
    run.score = 2480; run.duelsWon = 4;
    run.stats = { played: 47, burned: 9, harmonies: 8, damageDealt: 138 };
    return;
  }
  if (shot === 'loss') {
    duel.player.hp = 0;
    duel.foe.hp = 9;
    duel.over = 'lost';
    run.score = 720; run.duelsWon = 1;
    run.stats = { played: 23, burned: 6, harmonies: 3, damageDealt: 54 };
  }
}

startEmberField(document.getElementById('embers'));
bindInput(app, handlers);
const shot = params.get('shot');
if (shot) {
  document.documentElement.classList.add('shot-mode'); // settled frame, no mid-animation blur
  ui.dealAnim = false;
  stageShot(shot);
}
else { startDuel(run); run.phase = 'title'; }
render();
