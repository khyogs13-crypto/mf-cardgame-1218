// ASHLEDGER input: mouse and keyboard drive the same handlers, so the duel
// plays identically either way. Keys 1-5 play a card, B arms burn mode,
// Space ends the turn, M mutes, R restarts from an end screen.

export function bindInput(root, handlers) {
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (button) {
      handlers.action(button.dataset.action, button.dataset);
      return;
    }
    const card = event.target.closest('.hand .card');
    if (card) handlers.card(card.dataset.uid);
  });

  addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key >= '1' && key <= '9') handlers.cardAt(Number(key) - 1);
    else if (key === 'b') handlers.action('burn', {});
    else if (key === ' ' || key === 'enter') { event.preventDefault(); handlers.action('end', {}); }
    else if (key === 'm') handlers.action('mute', {});
    else if (key === 'r') handlers.action('restart', {});
    else if (key === 'escape') handlers.action('cancel', {});
  });
}
