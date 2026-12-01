export type Field = 'firstName' | 'lastName' | 'email' | 'password';
export type Stage = 0 | 1 | 2 | 3;
export type FieldErrors = Partial<Record<Field, string>>;

export const STAGE_TITLES = ['NAME', 'EMAIL', 'PASSWORD', 'START'] as const;

export const STAGE_FIELDS: Record<Stage, Field[]> = {
  0: ['firstName', 'lastName'],
  1: ['email'],
  2: ['password'],
  3: [],
};

const STAGES: Stage[] = [0, 1, 2, 3];

export function stageOfField(field: Field): Stage {
  return STAGES.find((s) => STAGE_FIELDS[s].includes(field)) as Stage;
}

export function stageHasErrors(stage: Stage, errors: FieldErrors): boolean {
  return STAGE_FIELDS[stage].some((f) => !!errors[f]);
}

export function earliestErrorStage(errors: FieldErrors): Stage | null {
  return STAGES.find((s) => stageHasErrors(s, errors)) ?? null;
}
