// ASHLEDGER rendering: the whole table as DOM, so card text stays crisp and
// readable at thumbnail size. Suits are told apart by shape, colour AND
// name; life, shield, poison and ember always show numbers, never colour
// alone. One render function per screen region, named for its job.

import { SUITS, MODES, RELICS, CONTENT_COUNTS, suitById, formById } from './cards.js';
import { MAX_BURNS_PER_TURN } from './engine.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function cardFace(card, { index = null, affordable = true, burnMode = false, mini = false } = {}) {
  const suit = suitById(card.suit);
  const form = formById(card.form);
  return `
  <article class="card ${mini ? 'card-mini' : ''} ${affordable ? 'affordable' : 'unaffordable'} ${burnMode ? 'burnable' : ''}"
      data-uid="${card.uid}" style="--suit:${suit.color};--deep:${suit.deep}"
      aria-label="${esc(card.name)}, cost ${card.cost} ember, ${esc(card.effect)}, ${esc(card.rider)}">
    <div class="card-top">
      <span class="cost" title="ember cost">${card.cost}</span>
      <span class="card-name">${esc(card.name)}</span>
      <span class="suit-glyph" title="${suit.name} suit">${suit.glyph}</span>
    </div>
    <div class="card-art"><span class="art-glyph">${suit.glyph}</span><span class="art-icon">${form.icon}</span>
      <span class="card-power">${card.power}</span></div>
    <p class="card-effect">${esc(card.effect)}</p>
    <p class="card-rider">${esc(card.rider)}</p>
    ${index !== null ? `<span class="key-hint">${index + 1}</span>` : ''}
    ${burnMode ? '<span class="burn-stamp">BURN?</span>' : ''}
  </article>`;
}

export function cardBack(count) {
  return Array.from({ length: count }, (_, i) =>
    `<div class="card-back" style="--i:${i}" aria-hidden="true"><span>✦</span></div>`).join('');
}

function statusChips(side) {
  const chips = [];
  if (side.shield > 0) chips.push(`<span class="chip chip-shield">⛨ Shield ${side.shield}</span>`);
  if (side.poison > 0) chips.push(`<span class="chip chip-poison">✦ Poison ${side.poison}</span>`);
  if (side.weak > 0) chips.push(`<span class="chip chip-weak">⌘ Weak −${side.weak}</span>`);
  return chips.join('') || '<span class="chip chip-none">no ward, no venom</span>';
}

function lifeBar(side, label) {
  const pct = Math.max(0, Math.round((side.hp / side.maxHp) * 100));
  return `
  <div class="life">
    <div class="life-head"><span>${esc(label)}</span><strong>♥ ${side.hp} / ${side.maxHp}</strong></div>
    <div class="life-track"><div class="life-fill ${pct <= 30 ? 'life-low' : ''}" style="width:${pct}%"></div></div>
    <div class="chips">${statusChips(side)}</div>
  </div>`;
}

function emberPips(side) {
  const pips = Array.from({ length: Math.max(side.maxEmber, side.ember) }, (_, i) =>
    `<span class="pip ${i < side.ember ? 'pip-full' : 'pip-empty'}">◆</span>`).join('');
  return `<div class="ember" title="ember to spend on cards"><span class="ember-label">EMBER ${side.ember}</span>${pips}</div>`;
}

function intentForecast(duel) {
  if (!duel.intent) return '<div class="intent"><h3>FORECAST</h3><p>The Keeper hesitates.</p></div>';
  const suit = suitById(duel.intent.suit);
  const form = formById(duel.intent.form);
  return `
  <div class="intent ${duel.intentCountered ? 'intent-countered' : ''}" style="--suit:${suit.color}">
    <h3>FORECAST ${duel.intentCountered ? '· COUNTERED ✓' : ''}</h3>
    <p class="intent-card"><span class="intent-glyph">${suit.glyph}</span> ${esc(duel.intent.name)} <strong>${duel.intent.power}</strong> ${form.icon}</p>
    <p class="intent-hint">${duel.intentCountered
      ? 'Halved. The ledger flinches.'
      : `Play a ${suit.glyph} ${suit.name} card to halve it.`}</p>
  </div>`;
}

function keeperPanel(run) {
  const duel = run.duel;
  const keeper = duel.keeper;
  return `
  <section class="panel keeper-panel">
    <div class="medallion" style="--hue:${keeper.hue}">${esc(keeper.name[0])}</div>
    <div class="keeper-meta">
      <h2>${esc(keeper.name)}</h2>
      <p class="keeper-title">${esc(keeper.title)}</p>
      ${lifeBar(duel.foe, 'Keeper life')}
    </div>
    <div class="keeper-hand" aria-label="Keeper hand, ${duel.foe.hand.length} cards face down">
      ${cardBack(duel.foe.hand.length)}
      <span class="hand-count">${duel.foe.hand.length} cards · deck ${duel.foe.deck.length}</span>
    </div>
    ${intentForecast(duel)}
  </section>`;
}

function tableCentre(run, ui) {
  const duel = run.duel;
  const played = duel.lastPlayed.map(({ who, card }) =>
    `<div class="played played-${who}"><span class="played-who">${who === 'player' ? 'YOU PLAYED' : `${esc(duel.keeper.name.toUpperCase())} PLAYED`}</span>${cardFace(card, { mini: true })}</div>`).join('');
  const harmonyPips = SUITS.map((suit) => {
    const n = duel.player.suitsPlayedThisTurn.filter((s) => s === suit.id).length;
    return `<span class="harmony-pip ${n ? 'harmony-on' : ''}" style="--suit:${suit.color}" title="${suit.name} played this turn: ${n}">${suit.glyph}${n ? `×${n}` : ''}</span>`;
  }).join('');
  return `
  <section class="table-centre">
    <div class="ledger-book">
      <span class="ledger-turn">TURN ${duel.turn}</span>
      <span class="ledger-ash">♨ ash burned: ${run.stats.burned}</span>
      <span class="ledger-harmony" title="Suit Harmony: 2nd card of a suit strikes +2, 3rd sings +4">${harmonyPips}</span>
    </div>
    <div class="played-row">${played || '<p class="played-empty">The ledger waits for your first card.</p>'}</div>
    ${ui.banner ? `<div class="banner banner-${ui.banner.kind}">${esc(ui.banner.text)}</div>` : ''}
  </section>`;
}

function playerPanel(run, ui) {
  const duel = run.duel;
  const player = duel.player;
  const relics = run.relics.map((id) => {
    const relic = RELICS.find((r) => r.id === id);
    return `<span class="relic-chip" title="${esc(relic.text)}">${relic.icon} ${esc(relic.name)}</span>`;
  }).join('');
  const burnsLeft = MAX_BURNS_PER_TURN - player.burnsThisTurn;
  return `
  <section class="panel player-panel">
    <div class="player-meta">
      ${lifeBar(player, 'Your life')}
      ${emberPips(player)}
      <div class="score-line">SCORE <strong>${run.score}</strong> · deck ${player.deck.length} · discard ${player.discard.length}</div>
      <div class="relic-row">${relics || '<span class="relic-chip relic-none">no relics yet</span>'}</div>
    </div>
    <div class="hand ${ui.dealAnim ? 'hand-dealing' : ''}" role="group" aria-label="Your hand">
      ${player.hand.map((card, i) => cardFace(card, {
        index: i,
        affordable: card.cost <= player.ember,
        burnMode: ui.burnMode,
      })).join('') || '<p class="hand-empty">Your hand is ash. End the turn to draw.</p>'}
    </div>
    <div class="controls">
      <button class="btn btn-burn ${ui.burnMode ? 'btn-active' : ''}" data-action="burn" ${burnsLeft <= 0 ? 'disabled' : ''}>
        ♨ Burn a card (${burnsLeft} left) <small>+2 ember · Keeper +2 shield · B</small>
      </button>
      <button class="btn btn-end" data-action="end">End turn <small>Space</small></button>
      <button class="btn btn-quiet" data-action="mute">${ui.muted ? '♪ sound off' : '♪ sound on'} <small>M</small></button>
    </div>
  </section>`;
}

function logPanel(run) {
  return `<aside class="log" aria-live="polite">${run.log.map((line) => `<p>${esc(line)}</p>`).join('')}</aside>`;
}

export function duelScreen(run, ui) {
  return `
  <main class="table">
    ${keeperPanel(run)}
    ${tableCentre(run, ui)}
    ${playerPanel(run, ui)}
    ${logPanel(run)}
    ${duelEndOverlay(run)}
  </main>`;
}

function duelEndOverlay(run) {
  const duel = run.duel;
  if (!duel?.over) return '';
  if (duel.over === 'lost') return ''; // defeat screen replaces the table
  return `
  <div class="overlay"><div class="overlay-card">
    <p class="overlay-kicker">LEDGER BALANCED</p>
    <h2>${esc(duel.keeper.name)} is settled.</h2>
    <p class="overlay-quote">“${esc(duel.keeper.taunt)}”</p>
    <p>Score <strong>${run.score}</strong> · life left <strong>♥ ${duel.player.hp}</strong></p>
    <button class="btn btn-end" data-action="advance">Claim your relic →</button>
  </div></div>`;
}

export function titleScreen(run, ui, showcaseCards) {
  const c = CONTENT_COUNTS;
  return `
  <main class="table table-title">
    <div class="title-backdrop">${duelScreen(run, { ...ui, banner: null })}</div>
    <div class="overlay overlay-title"><div class="title-card">
      <p class="overlay-kicker">A CARD DUEL OF DEBTS</p>
      <h1>ASHLEDGER</h1>
      <p class="tagline">Every card you burn for ember mends the Keeper you are
        trying to kill. Spend your hand — or feed your enemy.</p>
      <div class="showcase">${showcaseCards.map((card) => cardFace(card, { mini: true })).join('')}</div>
      <div class="mode-row">
        ${MODES.map((mode) => `
          <button class="btn btn-mode" data-action="start" data-mode="${mode.id}">
            <strong>${mode.name}</strong><small>${mode.text}</small>
          </button>`).join('')}
      </div>
      <ul class="howto">
        <li><strong>Click a card</strong> (or keys 1–5) to play it. Match the <strong>FORECAST</strong> suit to halve the Keeper's blow.</li>
        <li><strong>♨ Burn</strong> a card for +2 ember — but the ash gives the Keeper +2 shield.</li>
        <li><strong>Suit Harmony:</strong> 2nd card of a suit in a turn strikes +2, the 3rd sings +4 and draws.</li>
      </ul>
      <p class="counts">${c.cards} cards · ${c.suits} suits · ${c.forms} forms · ${c.relics} relics · ${c.keepers} Keepers · ${c.modes} modes</p>
    </div></div>
  </main>`;
}

export function relicScreen(run, choices) {
  return `
  <main class="table">
    <div class="overlay"><div class="overlay-card overlay-wide">
      <p class="overlay-kicker">THE LEDGER PAYS OUT</p>
      <h2>Draft one relic</h2>
      <p>Score <strong>${run.score}</strong> · duels won <strong>${run.duelsWon}</strong>. The next Keeper is already writing.</p>
      <div class="relic-choices">
        ${choices.map((relic) => `
          <button class="relic-card" data-action="relic" data-relic="${relic.id}">
            <span class="relic-icon">${relic.icon}</span>
            <strong>${esc(relic.name)}</strong>
            <span>${esc(relic.text)}</span>
          </button>`).join('')}
      </div>
    </div></div>
  </main>`;
}

function statsTable(run) {
  const s = run.stats;
  return `<table class="stats">
    <tr><td>Final score</td><td><strong>${run.score}</strong></td></tr>
    <tr><td>Duels won</td><td>${run.duelsWon}</td></tr>
    <tr><td>Cards played</td><td>${s.played}</td></tr>
    <tr><td>Cards burned to ash</td><td>${s.burned}</td></tr>
    <tr><td>Suit Harmonies</td><td>${s.harmonies}</td></tr>
    <tr><td>Damage dealt</td><td>${s.damageDealt}</td></tr>
  </table>`;
}

export function victoryScreen(run) {
  return `
  <main class="table"><div class="overlay"><div class="overlay-card">
    <p class="overlay-kicker">★ THE FINAL LEDGER CLOSES ★</p>
    <h2 class="win-title">YOU WIN — DEBT FREE</h2>
    <p>Every Keeper settled, every ash accounted for. The ledger burns clean.</p>
    ${statsTable(run)}
    <button class="btn btn-end" data-action="restart">Play again <small>R</small></button>
  </div></div></main>`;
}

export function defeatScreen(run) {
  const keeper = run.duel.keeper;
  return `
  <main class="table">
    <div class="title-backdrop">${duelScreen(run, { burnMode: false, banner: null, muted: false, dealAnim: false })}</div>
    <div class="overlay"><div class="overlay-card">
      <p class="overlay-kicker">THE LEDGER COLLECTS</p>
      <h2 class="lose-title">YOU LOSE — BALANCE DUE</h2>
      <p class="overlay-quote">“${esc(keeper.taunt)}” — ${esc(keeper.name)}</p>
      ${statsTable(run)}
      <button class="btn btn-end" data-action="restart">Try again <small>R</small></button>
    </div></div>
  </main>`;
}
