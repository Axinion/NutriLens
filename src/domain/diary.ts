import { nutrientIds, unknownNutrients } from '@/data/models';
import type { NutrientId, Nutrients } from '@/data/models';
import type {
  DiaryEntry,
  GoalProfile,
  NutrientGoal,
} from '@/data/diary-models';

export function summarizeEntries(
  entries: (Pick<DiaryEntry, 'grams' | 'nutrientSnapshot'> & {
    knownSubtotalSnapshot?: Nutrients;
    coverageSnapshot?: Record<NutrientId, number>;
  })[],
) {
  const known = unknownNutrients(),
    coverage = {} as Record<NutrientId, number>;
  const mass = entries.reduce((sum, entry) => sum + entry.grams, 0);
  for (const id of nutrientIds) {
    let total = 0,
      knownMass = 0;
    for (const entry of entries) {
      const value = entry.knownSubtotalSnapshot
        ? entry.knownSubtotalSnapshot[id]
        : entry.nutrientSnapshot[id];
      if (value !== null) {
        total += value;
        knownMass += entry.grams * (entry.coverageSnapshot?.[id] ?? 1);
      }
    }
    known[id] = knownMass > 0 ? total : null;
    coverage[id] = mass > 0 ? knownMass / mass : 0;
  }
  return { known: known as Nutrients, coverage, mass, count: entries.length };
}
export function applicableGoals(profiles: GoalProfile[], date: string) {
  return (
    profiles
      .filter((profile) => profile.effectiveFrom <= date)
      .sort(
        (a, b) =>
          b.effectiveFrom.localeCompare(a.effectiveFrom) ||
          b.sequence - a.sequence,
      )[0] ?? null
  );
}
export function goalCaption(goal: NutrientGoal, unit: string) {
  const base =
    goal.kind === 'minimum'
      ? `Selected aim ${goal.min} ${unit}`
      : goal.kind === 'maximum'
        ? `Selected upper limit ${goal.max} ${unit}`
        : `Selected range ${goal.min}–${goal.max} ${unit}`;
  return (
    base +
    (goal.upperLimit === null
      ? ''
      : ` · UL ${goal.upperLimit} ${unit} (not a goal)`)
  );
}
export function goalProgress(
  goal: NutrientGoal,
  amount: number | null,
  coverage: number,
  complete: boolean,
) {
  if (amount === null || coverage < 0.999999)
    return {
      percent: null,
      label: 'Incomplete nutrient data; comparison unavailable.',
    };
  const denominator =
    goal.kind === 'maximum'
      ? goal.max!
      : goal.kind === 'range'
        ? goal.max!
        : goal.min!;
  const percent = Math.min(100, (amount / denominator) * 100);
  if (!complete)
    return { percent, label: 'Partial day · recorded amount only.' };
  if (
    (goal.upperLimit !== null && amount > goal.upperLimit) ||
    (goal.max !== null && amount > goal.max)
  )
    return { percent, label: 'Above selected upper limit.' };
  if (goal.min !== null && amount < goal.min)
    return { percent, label: 'Below selected aim.' };
  return {
    percent,
    label:
      goal.kind === 'maximum'
        ? 'Within selected upper limit.'
        : 'Selected aim or range reached; more is not necessarily better.',
  };
}
