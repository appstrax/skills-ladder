/** Swag is something to wear or use; a perk is time off or a treat. */
export type StoreCategory = 'swag' | 'perk';

/** Something a learner can spend coins on. */
export interface StoreItem {
  id: string;
  name: string;
  description: string;
  category: StoreCategory;
  /** Price in coins. */
  price: number;
  /** 16×16 pixel art, one palette letter per pixel (see store-items.data.ts). */
  sprite: readonly string[];
}
