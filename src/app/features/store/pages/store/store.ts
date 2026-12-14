import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { SessionStore } from '../../../../core/state/session.store';
import { formatNumber } from '../../../../core/utils/format.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { PageHeader } from '../../../../shared/components/page-header/page-header';
import { StoreItemCard } from '../../components/store-item-card/store-item-card';
import { STORE_ITEMS } from '../../data/store-items.data';

/** Swag and perks to spend coins on. Browse only for now: buying comes with SLHD-50. */
@Component({
  selector: 'app-store',
  imports: [Icon, PageHeader, StoreItemCard],
  templateUrl: './store.html',
  styleUrl: './store.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Store {
  private readonly session = inject(SessionStore);

  readonly items = STORE_ITEMS;
  readonly balance = computed(() => formatNumber(this.session.user().coins));
}
