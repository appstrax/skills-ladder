import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SessionStore } from '../../../../core/state/session.store';
import { DrawerDetail } from '../../models/path-tree.model';
import { NodeDrawer } from './node-drawer';

describe('NodeDrawer enrolment', () => {
  let fixture: ComponentFixture<NodeDrawer>;
  let drawer: NodeDrawer;

  const detail = (action: DrawerDetail['action'], deniedNote?: string): DrawerDetail => ({
    kind: 'course',
    kicker: 'Path · Rung 1',
    title: 'Writing runbooks',
    state: 'open',
    facts: [],
    listTitle: '',
    list: [],
    people: [],
    peopleTitle: '',
    action,
    enrolment: { courseId: 'a', price: 900, deniedNote },
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    [...el().querySelectorAll('button')].find((b) => b.textContent?.trim() === text);

  function show(d: DrawerDetail): void {
    fixture.componentRef.setInput('detail', d);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(NodeDrawer);
    drawer = fixture.componentInstance;
  });

  it('requests a paid course from the drawer', async () => {
    const request = vi
      .spyOn(TestBed.inject(SessionStore), 'requestEnrolment')
      .mockResolvedValue(null);
    show(detail({ label: 'Request enrolment', course: 'request' }));

    button('Request enrolment')!.click();
    fixture.detectChanges();
    const reason = el().querySelector('textarea')!;
    reason.value = 'For the runbooks on the client project';
    reason.dispatchEvent(new Event('input'));
    button('Send request')!.click();
    await fixture.whenStable();

    expect(request).toHaveBeenCalledWith({
      courseId: 'a',
      reason: 'For the runbooks on the client project',
      start: 'As soon as possible',
    });
    expect(drawer.enrolling()).toBe(false);
  });

  it('starts a free course through the page', () => {
    const action = vi.fn();
    drawer.action.subscribe(action);
    const start = { label: 'Start course', course: 'start' as const, courseId: 'a' };
    show({ ...detail(start), enrolment: undefined });
    button('Start course')!.click();
    expect(action).toHaveBeenCalledWith(start);
  });

  // e.g. an onboarding course finished before proof was asked for: nothing to open.
  it('has no footer when there is nothing to do', () => {
    show({ ...detail(null), enrolment: undefined });
    expect(el().querySelector('.foot')).toBeNull();
  });

  it('shows a pending request, which can be cancelled once at a time', () => {
    const action = vi.fn();
    drawer.action.subscribe(action);
    const pending = { label: 'Request pending', course: 'pending' as const, courseId: 'a' };
    show(detail(pending));
    expect(button('Request pending')!.disabled).toBe(true);
    button('Cancel request')!.click();
    expect(action).toHaveBeenCalledWith(pending);

    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();
    expect(button('Cancel request')!.disabled).toBe(true);
  });

  // Escape mustn't close the drawer over a reason the learner is typing.
  it('stays open on Escape while the request form is open', () => {
    const closed = vi.fn();
    drawer.closed.subscribe(closed);
    show(detail({ label: 'Request enrolment', course: 'request' }));
    button('Request enrolment')!.click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).not.toHaveBeenCalled();
  });

  it('shows why a request was denied, and lets the learner ask again', () => {
    show(detail({ label: 'Request enrolment', course: 'request' }, 'Not this quarter'));
    expect(el().querySelector('.denied')?.textContent).toContain('Not this quarter');
    expect(button('Request enrolment')).toBeTruthy();
  });
});
