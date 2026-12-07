import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { AdminPaths } from './admin-paths';

describe('AdminPaths', () => {
  // Each path folds down to its header, so the page opens as a short list of paths.
  it('shows every path folded, opening one by its header', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(AdminPaths);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;

    const folds = [...page.querySelectorAll<HTMLDetailsElement>('details.path-fold')];
    expect(folds.length).toBe(TestBed.inject(CareerPathsService).paths().length);
    expect(folds.every((d) => !d.open)).toBe(true);

    const head = folds[0].querySelector<HTMLElement>(':scope > summary')!;
    expect(head.textContent).toContain(TestBed.inject(CareerPathsService).paths()[0].name);
    head.click();
    expect(folds[0].open).toBe(true);
  });
});
