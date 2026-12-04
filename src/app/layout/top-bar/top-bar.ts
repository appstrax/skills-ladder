import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

import { CareerPathsService } from '../../core/services/career-paths.service';
import { AuthStore } from '../../core/state/auth.store';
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
  private readonly paths = inject(CareerPathsService);
  private readonly auth = inject(AuthStore);

  /** Icon for the theme the toggle switches to. */
  readonly themeIcons: Record<ThemeMode, IconName> = {
    light: 'sun',
    dark: 'moon',
    retro: 'gamepad',
  };

  private readonly baseNav: NavItem[] = [
    { label: 'Dashboard', link: '/dashboard' },
    { label: 'Courses', link: '/courses' },
    { label: 'My path', link: '/my-path' },
    { label: 'Leaderboard', link: '/leaderboard' },
  ];
  /** Admin accounts also get the admin pages, whichever view they're using. */
  readonly nav = computed<NavItem[]>(() =>
    this.session.canAdmin() ? [...this.baseNav, { label: 'Admin', link: '/admin' }] : this.baseNav
  );

  /**
   * Admins switch between the admin and learner views. Leaving the admin view asks first if a
   * ladder has unsaved edits, since they'd be lost.
   */
  toggleAdmin(): void {
    const leaving = this.session.isAdmin() && this.paths.unsavedEdits();
    if (leaving && !confirm('Discard your unsaved ladder changes?')) return;
    this.session.toggleAdmin();
  }

  /**
   * Signs out and clears this browser's copy of the learner's progress (it stays on the API).
   * Leaves the page first, so the editor can still keep unsaved changes by cancelling.
   */
  async logOut(): Promise<void> {
    // Sign in is for guests, so leave for the dashboard first; that's where unsaved edits ask.
    if (!(await this.router.navigateByUrl('/dashboard'))) return;
    await this.auth.logout();
    this.session.logOut();
    await this.router.navigateByUrl('/signin');
  }
}
