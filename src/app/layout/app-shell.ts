import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { CourseCatalogueService } from '../core/services/course-catalogue.service';
import { SessionStore } from '../core/state/session.store';
import { Navbar } from './navbar/navbar';

/** Signed-in shell: a sidebar on wide screens (a top bar on narrow ones) beside the routed page. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, Navbar],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.scss',
  // Coming back to the tab picks up what admins decided or changed in the meantime.
  host: { '(window:focus)': 'refresh()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppShell {
  private readonly session = inject(SessionStore);
  private readonly catalogue = inject(CourseCatalogueService);

  refresh(): void {
    void this.session.load();
    void this.catalogue.load();
  }
}
