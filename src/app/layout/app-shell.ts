import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { Navbar } from './navbar/navbar';

/** Signed-in shell: a sidebar on wide screens (a top bar on narrow ones) beside the routed page. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, Navbar],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppShell {}
