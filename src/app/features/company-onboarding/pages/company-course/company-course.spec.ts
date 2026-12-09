import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import type { OnboardingClaim } from '@shared/learner-api';

import { CatalogueApiService } from '../../../../core/services/catalogue-api.service';
import { fakeCatalogueApi } from '../../../../core/services/catalogue-api.testing';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { SessionStore } from '../../../../core/state/session.store';
import { snapshotOf } from '../../../../core/state/session.store.testing';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { CompanyCoursePage } from './company-course';

describe('CompanyCoursePage', () => {
  let session: InstanceType<typeof SessionStore>;
  let submit: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CatalogueApiService, useValue: fakeCatalogueApi() },
      ],
    });
    session = TestBed.inject(SessionStore);
    submit = vi.spyOn(session, 'submitOnboarding').mockResolvedValue(null);
    vi.spyOn(TestBed.inject(ToastService), 'show');
    // The page goes back to the onboarding tree after a send, which isn't routed here.
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  async function render(id = 'cadence') {
    const fixture = TestBed.createComponent(CompanyCoursePage);
    fixture.componentRef.setInput('id', id);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const text = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
    return { fixture, page: fixture.componentInstance, el, text };
  }

  const claim = (over: Partial<OnboardingClaim>): OnboardingClaim => ({
    id: 7,
    status: 'pending',
    submittedAt: '2026-12-08T10:00:00.000Z',
    steps: [
      {
        stepId: 'install-skill',
        title: 'Install the Cadence skill',
        expected: '',
        proof: { kind: 'screenshot', name: 'skill.png', type: 'image/png' },
      },
      {
        stepId: 'add-ticket',
        title: 'Add a ticket',
        expected: '',
        proof: { kind: 'link', url: 'https://cadence.example/ticket/1' },
      },
      {
        stepId: 'implement-ticket',
        title: 'Implement a ticket',
        expected: '',
        proof: { kind: 'screenshot', name: 'board.png', type: 'image/png' },
      },
    ],
    review: null,
    history: [],
    ...over,
  });

  it('shows each step with what to send, and the input its proof needs', async () => {
    const { el } = await render();
    expect(el.querySelectorAll('.step').length).toBe(3);
    expect(el.querySelectorAll('.expected')[1].textContent).toContain(
      'The link to your ticket in Cadence'
    );
    expect(el.querySelectorAll('input[type="file"]').length).toBe(2);
    expect(el.querySelectorAll('input[type="url"]').length).toBe(1);
  });

  it('says what’s missing instead of sending', async () => {
    const { fixture, page, el } = await render();
    await page.send();
    await fixture.whenStable();
    expect(submit).not.toHaveBeenCalled();
    expect(
      Array.from(el.querySelectorAll('.step-error')).map((e) => e.textContent?.trim())
    ).toEqual(['Choose a screenshot.', 'Paste the link.', 'Choose a screenshot.']);
  });

  it('sends every step’s proof together', async () => {
    const { page } = await render();
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'shot.png', {
      type: 'image/png',
    });
    page.update('install-skill', { file: png });
    page.update('add-ticket', { url: ' https://cadence.example/ticket/1 ' });
    page.update('implement-ticket', { file: png });
    await page.send();

    expect(submit).toHaveBeenCalledWith('cadence', {
      steps: [
        {
          stepId: 'install-skill',
          kind: 'screenshot',
          name: 'shot.png',
          type: 'image/png',
          base64: 'iVBORw==',
        },
        { stepId: 'add-ticket', kind: 'link', url: 'https://cadence.example/ticket/1' },
        {
          stepId: 'implement-ticket',
          kind: 'screenshot',
          name: 'shot.png',
          type: 'image/png',
          base64: 'iVBORw==',
        },
      ],
    });
  });

  it('shows what was sent while it waits for review, with nothing to fill in', async () => {
    session.hydrate(snapshotOf(session, { onboarding: { cadence: claim({}) } }));
    const { el, text } = await render();
    expect(text()).toContain('An admin is checking your proof');
    expect(el.querySelector('input')).toBeNull();
    expect(el.querySelector<HTMLAnchorElement>('.sent-link')?.href).toBe(
      'https://cadence.example/ticket/1'
    );
    expect(el.querySelector<HTMLImageElement>('img.shot')?.getAttribute('src')).toBe(
      '/api/me/learner/onboarding/7/steps/install-skill/screenshot'
    );
  });

  it('shows the admin’s note on proof sent back, keeping the links to fix', async () => {
    session.hydrate(
      snapshotOf(session, {
        onboarding: {
          cadence: claim({
            status: 'rejected',
            review: { by: 'Ada Admin', at: '2026-12-08T11:00:00.000Z', note: 'Wrong board.' },
          }),
        },
      })
    );
    const { el } = await render();
    const banner = el.querySelector('.banner--back')!;
    expect(banner.querySelector('strong')?.textContent).toBe('Ada Admin sent this back');
    expect(banner.textContent).toContain('Wrong board.');
    expect(el.querySelector<HTMLInputElement>('input[type="url"]')?.value).toBe(
      'https://cadence.example/ticket/1'
    );
    expect(el.querySelector('button[type="submit"]')?.textContent).toContain('Send again');
  });

  // A course an admin added arrives with the catalogue, after the learner's snapshot.
  it('fills in proof sent back once the course arrives', async () => {
    session.hydrate(
      snapshotOf(session, {
        onboarding: {
          'onboarding-4': claim({
            status: 'rejected',
            steps: [
              {
                stepId: 'send-a-claim',
                title: 'Send a claim',
                expected: '',
                proof: { kind: 'link', url: 'https://expenses.example/claim/1' },
              },
            ],
            review: { by: 'Ada Admin', at: '2026-12-08T11:00:00.000Z', note: 'Wrong claim.' },
          }),
        },
      })
    );
    const catalogue = TestBed.inject(CourseCatalogueService);
    await catalogue.load();
    const { fixture, page, el } = await render('onboarding-4');
    expect(page.course()).toBeNull();

    await catalogue.addOnboarding({
      title: 'Expense claims',
      icon: 'coins',
      summary: 'Claim back what you spend on client work.',
      minutes: 15,
      steps: [
        {
          id: 'send-a-claim',
          title: 'Send a claim',
          instructions: '',
          expected: 'A link to your claim.',
          proof: 'link',
        },
      ],
    });
    await fixture.whenStable();
    expect(el.querySelector<HTMLInputElement>('input[type="url"]')?.value).toBe(
      'https://expenses.example/claim/1'
    );
  });

  it('shows a course that’s verified as done', async () => {
    session.hydrate(
      snapshotOf(session, {
        companyDone: ['cadence'],
        onboarding: {
          cadence: claim({
            status: 'verified',
            review: { by: 'Ada Admin', at: '2026-12-08T11:00:00.000Z', note: '' },
          }),
        },
      })
    );
    const { el, text } = await render();
    expect(text()).toContain('Verified by Ada Admin on 8 Dec. +100 XP.');
    expect(el.querySelector('button[type="submit"]')).toBeNull();
  });

  // Courses finished before onboarding asked for proof are verified with nothing sent.
  it('shows a course done before proof was asked for, without breaking', async () => {
    session.hydrate(snapshotOf(session, { companyDone: ['time-tracker'] }));
    const { el } = await render('time-tracker');
    expect(el.querySelector('.banner--done')?.textContent).toContain(
      'Done before onboarding asked for proof'
    );
    expect(el.querySelector('.step-title')?.textContent).toBe('Add a time entry');
    expect(el.querySelector('.back app-icon svg')).not.toBeNull();
    expect(el.querySelector('.sent')).toBeNull();
    expect(el.querySelector('button[type="submit"]')).toBeNull();
  });

  // Choosing a file takes focus away from the window, and coming back reloads the catalogue.
  // That fresh copy of the course mustn't throw away the screenshot just chosen.
  it('keeps a chosen screenshot when the catalogue reloads', async () => {
    const { page } = await render('time-tracker');
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'entry.png', {
      type: 'image/png',
    });
    page.update('add-entry', { file: png });
    await TestBed.inject(CourseCatalogueService).load();
    expect(page.draft('add-entry').file).toBe(png);
    await page.send();
    expect(submit).toHaveBeenCalled();
  });
});
