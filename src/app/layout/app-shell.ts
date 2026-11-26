import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { TopBar } from './top-bar/top-bar';

/** Signed-in shell: sticky top bar + routed page. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, TopBar],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppShell {}
