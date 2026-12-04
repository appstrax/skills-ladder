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
  icon: IconName;
}

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, RouterLinkActive, Logo, Icon, Avatar, CharacterSprite, NotificationMenu],
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Navbar {
  protected readonly session = inject(SessionStore);
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthStore);
  private readonly paths = inject(CareerPathsService);

  /** Icon for the theme the toggle switches to. */
  readonly themeIcons: Record<ThemeMode, IconName> = {
    light: 'sun',
    dark: 'moon',
    retro: 'gamepad',
  };

  private readonly baseNav: NavItem[] = [
    { label: 'Dashboard', link: '/dashboard', icon: 'blocks' },
    { label: 'Courses', link: '/courses', icon: 'book' },
    { label: 'My path', link: '/my-path', icon: 'ladder' },
    { label: 'Mentors', link: '/mentors', icon: 'people' },
    { label: 'Community', link: '/community', icon: 'message' },
  ];
  /** Admin accounts also get the admin pages, whichever view they're using. */
  readonly nav = computed<NavItem[]>(() =>
    this.session.canAdmin()
      ? [...this.baseNav, { label: 'Admin', link: '/admin', icon: 'shield' }]
      : this.baseNav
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
   * Leaves the page first, so the editor can still keep unsaved changes by cancelling. Then ends
   * the server session (which also clears the bell and mentors) and goes to sign in.
   */
  async logOut(): Promise<void> {
    if (!(await this.router.navigateByUrl('/onboarding/welcome'))) return;
    this.session.logOut();
    await this.auth.logout();
    await this.router.navigateByUrl('/signin');
  }
}
