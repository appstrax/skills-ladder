export interface ChoosePathState {
  selected: string | null;
  selectedName: string;
  /** The learner's path when the page opened; null before their first choice. */
  current: string | null;
  /** Opened after company onboarding or from Profile, rather than inside sign-up onboarding. */
  isChange: boolean;
}

/** The choose-path button: what it says, and whether there's anything to do yet. */
export function choosePathAction(s: ChoosePathState): { label: string; disabled: boolean } {
  if (!s.selected) return { label: 'Pick a path', disabled: true };
  if (!s.isChange) return { label: `Continue with ${s.selectedName}`, disabled: false };
  if (!s.current) return { label: `Climb ${s.selectedName}`, disabled: false };
  if (s.selected === s.current) return { label: `You're on ${s.selectedName}`, disabled: true };
  return { label: `Switch to ${s.selectedName}`, disabled: false };
}
