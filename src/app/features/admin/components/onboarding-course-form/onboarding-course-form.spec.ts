import { TestBed } from '@angular/core/testing';

import type { OnboardingCourse } from '@shared/catalogue';

import { SEED_ONBOARDING } from '../../../../core/data/career-paths.data';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { OnboardingCourseForm } from './onboarding-course-form';

describe('OnboardingCourseForm', () => {
  const made: OnboardingCourse = {
    id: 'onboarding-new',
    title: 'Expense claims',
    icon: 'coins',
    summary: 'Claim back what you spend on client work.',
    minutes: 15,
    steps: [
      {
        id: 'send-a-claim',
        title: 'Send a claim',
        instructions: 'Claim a coffee.',
        expected: 'A screenshot of your claim.',
        proof: 'screenshot',
      },
    ],
    archived: false,
  };
  let catalogue: CourseCatalogueService;

  function render(course: OnboardingCourse | null = null) {
    const fixture = TestBed.createComponent(OnboardingCourseForm);
    fixture.componentRef.setInput('course', course);
    fixture.detectChanges();
    const saved: string[] = [];
    fixture.componentInstance.saved.subscribe((id) => saved.push(id));
    return {
      fixture,
      form: fixture.componentInstance,
      el: fixture.nativeElement as HTMLElement,
      saved,
    };
  }

  beforeEach(() => (catalogue = TestBed.inject(CourseCatalogueService)));

  it('adds a course with its steps, the proof each needs and what it should show', async () => {
    const add = vi.spyOn(catalogue, 'addOnboarding').mockResolvedValue(made);
    const { form, saved } = render();
    form.set('title', made.title);
    form.set('icon', made.icon);
    form.set('summary', made.summary);
    form.set('minutes', made.minutes);
    form.setStep(0, 'title', 'Send a claim');
    form.setStep(0, 'instructions', 'Claim a coffee.');
    form.setStep(0, 'expected', 'A screenshot of your claim.');
    form.addStep();
    form.setStep(1, 'title', 'Read the rules');
    form.setStep(1, 'expected', 'You read them.');
    form.setStep(1, 'proof', 'confirm');
    await form.submit();

    expect(add).toHaveBeenCalledWith({
      title: made.title,
      icon: made.icon,
      summary: made.summary,
      minutes: made.minutes,
      steps: [
        {
          title: 'Send a claim',
          instructions: 'Claim a coffee.',
          expected: 'A screenshot of your claim.',
          proof: 'screenshot',
        },
        { title: 'Read the rules', instructions: '', expected: 'You read them.', proof: 'confirm' },
      ],
    });
    expect(saved).toEqual([made.id]);
  });

  it('opens on the course being edited, and keeps step ids through a reorder', async () => {
    const course = SEED_ONBOARDING.find((c) => c.id === 'cadence')!;
    const update = vi.spyOn(catalogue, 'updateOnboarding').mockResolvedValue(null);
    const { fixture, form, el, saved } = render(course);
    expect(el.querySelector<HTMLInputElement>('input[name="title"]')?.value).toBe(course.title);
    expect(el.querySelector<HTMLTextAreaElement>('textarea[name="step-expected-1"]')?.value).toBe(
      course.steps[1].expected
    );

    form.moveStep(2, -1);
    form.removeStep(0);
    fixture.detectChanges();
    expect(el.querySelectorAll('.step').length).toBe(2);
    await form.submit();
    expect(update).toHaveBeenCalledWith(
      course.id,
      expect.objectContaining({ steps: [course.steps[2], course.steps[1]] })
    );
    expect(saved).toEqual([course.id]);
  });

  it('explains what is missing instead of sending', async () => {
    const add = vi.spyOn(catalogue, 'addOnboarding');
    const { fixture, form, el } = render();
    form.set('minutes', 0);
    await form.submit();
    fixture.detectChanges();

    expect(add).not.toHaveBeenCalled();
    expect(form.errors()).toEqual([
      'Give the course a title.',
      'Minutes must be a whole number from 1 to 600.',
      'Give step 1 a title.',
      'Say what step 1’s proof should show.',
    ]);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Give the course a title.');
  });

  it('shows the API’s refusal', async () => {
    vi.spyOn(catalogue, 'addOnboarding').mockResolvedValue('Choose an icon.');
    const { form, saved } = render();
    form.set('title', 'Expenses');
    form.setStep(0, 'title', 'One');
    form.setStep(0, 'expected', 'Something.');
    await form.submit();
    expect(form.errors()).toEqual(['Choose an icon.']);
    expect(saved).toEqual([]);
  });
});
