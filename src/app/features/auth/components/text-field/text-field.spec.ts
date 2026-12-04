import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { TextField } from './text-field';

describe('TextField', () => {
  let fixture: ComponentFixture<TextField>;
  let valueChanges: string[];
  let touches: number;

  const el = () => fixture.nativeElement as HTMLElement;
  const input = () => el().querySelector('input') as HTMLInputElement;

  function create(inputs: Record<string, unknown> = {}): void {
    fixture = TestBed.createComponent(TextField);
    const all = { fieldId: 'nick', label: 'Nickname', ...inputs };
    for (const [name, value] of Object.entries(all)) fixture.componentRef.setInput(name, value);
    valueChanges = [];
    touches = 0;
    fixture.componentInstance.valueChange.subscribe((v) => valueChanges.push(v));
    fixture.componentInstance.touched.subscribe(() => touches++);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    create();
  });

  it('renders a label tied to an input with the given id, type and autocomplete', () => {
    create({ type: 'email', autocomplete: 'email', placeholder: 'you@example.com' });
    const label = el().querySelector('label') as HTMLLabelElement;
    expect(label.textContent?.trim()).toBe('Nickname');
    expect(label.getAttribute('for')).toBe('nick');
    expect(input().id).toBe('nick');
    expect(input().type).toBe('email');
    expect(input().getAttribute('autocomplete')).toBe('email');
    expect(input().placeholder).toBe('you@example.com');
  });

  it('does not give the host element the id, so the id is unique on the page', () => {
    expect(el().id).not.toBe('nick');
    expect(el().querySelectorAll('#nick')).toHaveLength(1);
    expect(el().querySelector('#nick')).toBe(input());
  });

  it('shows the value it is given', () => {
    create({ value: 'jane' });
    expect(input().value).toBe('jane');
  });

  it('emits the typed value, and a touch when the field loses focus', () => {
    input().value = 'abc';
    input().dispatchEvent(new Event('input'));
    input().dispatchEvent(new Event('blur'));
    expect(valueChanges).toEqual(['abc']);
    expect(touches).toBe(1);
  });

  it('has no error markup and is not invalid when there is no error', () => {
    expect(input().getAttribute('aria-invalid')).toBeNull();
    expect(input().getAttribute('aria-describedby')).toBeNull();
    expect(el().querySelector('[role=alert]')).toBeNull();
  });

  it('shows an error as an alert, marks the input invalid and describes it by the error', () => {
    create({ error: 'Not good.' });
    const alert = el().querySelector('#nick-error') as HTMLElement;
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.textContent).toContain('Not good.');
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(input().getAttribute('aria-describedby')).toBe('nick-error');
  });

  it('shows a hint, described by the hint until there is an error', () => {
    create({ hint: '3 to 20 characters.' });
    expect(el().querySelector('#nick-hint')?.textContent).toContain('3 to 20');
    expect(input().getAttribute('aria-describedby')).toBe('nick-hint');
    fixture.componentRef.setInput('error', 'Too short.');
    fixture.detectChanges();
    expect(input().getAttribute('aria-describedby')).toBe('nick-error');
  });

  it('can put a link after the error message', () => {
    create({ error: 'Taken.', errorLink: { text: 'Sign in.', href: '/signin' } });
    const link = el().querySelector('#nick-error a') as HTMLAnchorElement;
    expect(link.textContent?.trim()).toBe('Sign in.');
    expect(link.getAttribute('href')).toBe('/signin');
  });

  it('passes autocapitalize through when asked to', () => {
    create({ autocapitalize: 'none' });
    expect(input().getAttribute('autocapitalize')).toBe('none');
  });
});
