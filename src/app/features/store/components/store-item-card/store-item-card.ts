import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { formatNumber } from '../../../../core/utils/format.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { PixelSprite } from '../../../../shared/components/pixel-sprite/pixel-sprite';
import { STORE_CATEGORY_LABELS } from '../../data/store-items.data';
import { StoreItem } from '../../models/store-item.model';

/** One item in the store grid: pixel art, category, name, description and price. */
@Component({
  selector: 'app-store-item-card',
  imports: [Icon, PixelSprite],
  templateUrl: './store-item-card.html',
  styleUrl: './store-item-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoreItemCard {
  readonly item = input.required<StoreItem>();

  readonly categoryLabel = computed(() => STORE_CATEGORY_LABELS[this.item().category]);
  readonly price = computed(() => formatNumber(this.item().price));
}
