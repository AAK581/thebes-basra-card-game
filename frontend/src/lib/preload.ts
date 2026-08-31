// Warm the browser cache with every card image before a game starts,
// so cards never pop in one by one as they are first drawn.

const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];

let started: Promise<void> | null = null;

export function preloadCardAssets(): Promise<void> {
  if (started) return started;
  const urls = ['assets/cards/back.png'];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      urls.push(`assets/cards/${rank}_of_${suit}.png`);
    }
  }
  started = Promise.all(
    urls.map(
      (src) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve(); // a missing image should not block the game
          img.src = src;
        })
    )
  ).then(() => {});
  return started;
}
