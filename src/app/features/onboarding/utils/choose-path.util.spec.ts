import { choosePathAction } from './choose-path.util';

describe('choosePathAction', () => {
  const action = (selected: string | null, current: string | null, isChange: boolean) =>
    choosePathAction({
      selected,
      selectedName: selected ? `${selected} path` : '',
      current,
      isChange,
    });

  it('asks for a pick until one is made', () => {
    expect(action(null, null, true)).toEqual({ label: 'Pick a path', disabled: true });
  });

  it('climbs the picked path on a first choice after company onboarding', () => {
    expect(action('a', null, true)).toEqual({ label: 'Climb a path', disabled: false });
  });

  it('continues onboarding with the picked path', () => {
    expect(action('a', null, false)).toEqual({ label: 'Continue with a path', disabled: false });
    expect(action('b', 'a', false)).toEqual({ label: 'Continue with b path', disabled: false });
  });

  it('switches only when changing to a different path', () => {
    expect(action('b', 'a', true)).toEqual({ label: 'Switch to b path', disabled: false });
    expect(action('a', 'a', true)).toEqual({ label: "You're on a path", disabled: true });
  });
});
