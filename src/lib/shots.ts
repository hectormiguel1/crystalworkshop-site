// Site screenshots, one folder per app under src/assets/shots/:
//   pulsedepot/, crystalworkshop/, ingame/ (the game itself).
// A picture is named by its path without ".webp" ("pulsedepot/library").
// To replace a picture, replace its file with one of the same name: no code change.
import type { ImageMetadata } from 'astro';

const files: Record<string, { default: ImageMetadata }> = {
  ...import.meta.glob<{ default: ImageMetadata }>('../assets/shots/pulsedepot/*.webp', { eager: true }),
  ...import.meta.glob<{ default: ImageMetadata }>('../assets/shots/crystalworkshop/*.webp', { eager: true }),
  ...import.meta.glob<{ default: ImageMetadata }>('../assets/shots/ingame/*.webp', { eager: true }),
};

export function shot(name: string): ImageMetadata {
  const found = files[`../assets/shots/${name}.webp`];
  if (!found) throw new Error(`missing screenshot src/assets/shots/${name}.webp`);
  return found.default;
}
