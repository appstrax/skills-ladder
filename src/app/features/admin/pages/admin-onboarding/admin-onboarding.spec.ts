import { TestBed } from '@angular/core/testing';

import { SEED_ONBOARDING } from '../../../../core/data/career-paths.data';
import { CatalogueApiService } from '../../../../core/services/catalogue-api.service';
import { fakeCatalogueApi } from '../../../../core/services/catalogue-api.testing';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { AdminOnboarding } from './admin-onboarding';

describe('AdminOnboarding', () => {
  async function render() {
    TestBed.configureTestingModule({
      providers: [{ provide: CatalogueApiService, useValue: fakeCatalogueApi() }],
    });
    await TestBed.inject(CourseCatalogueService).load();
    const fixture = TestBed.createComponent(AdminOnboarding);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const titles = (list: string) =>
      Array.from(el.querySelectorAll(`.${list} .course-title`)).map((t) => t.textContent?.trim());
    const button = (row: number, label: string) =>
      Array.from(el.querySelectorAll<HTMLElement>('.course')[row].querySelectorAll('button')).find(
        (b) => b.textContent?.includes(label)
      )!;
    return { fixture, el, titles, button };
  }

  it('lists the onboarding courses in order, with how long they take', async () => {
    const { el, titles } = await render();
    expect(titles('active')).toEqual(SEED_ONBOARDING.map((c) => c.title));
    expect(el.querySelectorAll('.course')[2].textContent?.replace(/\s+/g, ' ')).toContain(
      '3 steps, 30 min. Proof: screenshot, link'
    );
    expect(el.querySelector('.archived')).toBeNull();
  });

  it('archives a course to its own list, and restores it', async () => {
    const { fixture, titles, button } = await render();
    button(1, 'Archive').click();
    await fixture.whenStable();
    expect(titles('active')).not.toContain('Code Capsules');
    expect(titles('archived')).toEqual(['Code Capsules']);

    button(3, 'Restore').click();
    await fixture.whenStable();
    expect(titles('active')).toContain('Code Capsules');
  });

  it('opens the form for a new course and for an edit', async () => {
    const { fixture, el, button } = await render();
    Array.from(el.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('New course'))!
      .click();
    await fixture.whenStable();
    expect(el.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe(
      'New onboarding course'
    );

    fixture.componentInstance.editing.set(null);
    await fixture.whenStable();
    button(0, 'Edit').click();
    await fixture.whenStable();
    expect(el.querySelector<HTMLInputElement>('input[name="title"]')?.value).toBe('Time Tracker');
  });
});
