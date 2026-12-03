import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

import { SessionStore } from '../../core/state/session.store';
import { ThemeMode, ThemeService } from '../../core/theme/theme.service';
import { Avatar } from '../../shared/components/avatar/avatar';
import { CharacterSprite } from '../../shared/components/character-sprite/character-sprite';
import { Icon } from '../../shared/components/icon/icon';
import { IconName } from '../../shared/components/icon/icon.registry';
import { Logo } from '../../shared/components/logo/logo';
import { NotificationMenu } from '../notification-menu/notification-menu';

interface NavItem {
  label: string;
  link: string;
}

@Component({
  selector: 'app-top-bar',
  imports: [RouterLink, RouterLinkActive, Logo, Icon, Avatar, CharacterSprite, NotificationMenu],
  templateUrl: './top-bar.html',
  styleUrl: './top-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopBar {
  protected readonly session = inject(SessionStore);
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);

  /** Icon for the theme the toggle switches to. */
  readonly themeIcons: Record<ThemeMode, IconName> = { light: 'sun', dark: 'moon', retro: 'gamepad' };

  readonly nav: NavItem[] = [
    { label: 'Dashboard', link: '/dashboard' },
    { label: 'Courses', link: '/courses' },
    { label: 'My path', link: '/my-path' },
    { label: 'Leaderboard', link: '/leaderboard' },
  ];

  /** Admin-only nav: the ladder editor. */
  readonly adminNav: NavItem = { label: 'Admin', link: '/admin' };

  /**
   * Switching back to employee leaves any admin page first, since employees can't open them.
   * The role only changes once leaving succeeds (the editor may ask to keep unsaved changes).
   */
  async toggleAdmin(): Promise<void> {
    if (this.session.isAdmin() && this.router.url.startsWith('/admin')) {
      if (!(await this.router.navigateByUrl('/dashboard'))) return;
    }
    this.session.toggleAdmin();
  }

  /** Leaves the page first, so the editor can still keep unsaved changes by cancelling. */
  async logOut(): Promise<void> {
    if (await this.router.navigateByUrl('/onboarding/welcome')) this.session.logOut();
  }
}
