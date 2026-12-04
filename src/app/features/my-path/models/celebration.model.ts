/** The retro scenes a finished course can get. */
export type Celebration = 'pacman' | 'lumberjack' | 'brawl';

/**
 * A card's animation. During `scene` the card keeps its old look; at `reveal` it turns gold while
 * the scene finishes (and, for previews, holds gold a moment longer).
 */
export interface CelebrationScene {
  kind: Celebration;
  phase: 'scene' | 'reveal';
}
