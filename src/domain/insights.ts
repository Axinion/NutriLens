import type {
  DayStatus,
  DiaryEntry,
  GoalProfile,
  NutrientGoal,
} from '@/data/diary-models';
import type { NutrientId } from '@/data/models';
import { applicableGoals, summarizeEntries } from './diary';
import { isLocalDate, moveDate, parseLocalDate } from './dates';

export const FULL_COVERAGE = 0.999999;
export type InsightRange = { start: string; end: string };
export type InsightPeriod = 'daily' | '7' | '30' | 'custom';
export type Classification =
  | 'Below selected target'
  | 'Within selected range'
  | 'Above selected upper target'
  | 'Insufficient information';

// Calendar arithmetic at local noon, never elapsed milliseconds across DST.
export function rangeDates(range: InsightRange): string[] {
  if (
    !isLocalDate(range.start) ||
    !isLocalDate(range.end) ||
    range.start > range.end
  )
    throw new Error('Choose valid dates in order between 1900 and 2100.');
  const dates: string[] = [];
  for (let date = range.start; date <= range.end; date = moveDate(date, 1)) {
    dates.push(date);
    if (dates.length > 366)
      throw new Error('Choose a range of at most 366 days.');
    if (date === range.end) break;
  }
  return dates;
}

export function periodRange(
  end: string,
  period: Exclude<InsightPeriod, 'custom'>,
): InsightRange {
  const start = moveDate(
    end,
    period === 'daily' ? 0 : period === '7' ? -6 : -29,
  );
  const range = { start, end };
  rangeDates(range);
  return range;
}

export function weekRange(
  anchor: string,
  weekStart: 'monday' | 'sunday',
): InsightRange {
  const weekday = parseLocalDate(anchor).getDay();
  const offset = (weekday - (weekStart === 'monday' ? 1 : 0) + 7) % 7;
  const start = moveDate(anchor, -offset);
  const range = { start, end: moveDate(start, 6) };
  rangeDates(range);
  return range;
}

export function shiftRange(
  range: InsightRange,
  direction: -1 | 1,
): InsightRange {
  const count = rangeDates(range).length;
  const next = {
    start: moveDate(range.start, count * direction),
    end: moveDate(range.end, count * direction),
  };
  rangeDates(next);
  return next;
}

export function goalBounds(goal: NutrientGoal) {
  const uppers = [goal.max, goal.upperLimit].filter(
    (n): n is number => n !== null,
  );
  return { lower: goal.min, upper: uppers.length ? Math.min(...uppers) : null };
}

export function classifyIntake(
  amount: number | null,
  coverage: number,
  complete: boolean,
  goal: NutrientGoal | null,
  enabled: boolean,
): { label: Classification; reason: string } {
  if (!enabled)
    return {
      label: 'Insufficient information',
      reason: 'Target comparisons are turned off.',
    };
  if (!complete)
    return {
      label: 'Insufficient information',
      reason: 'This day is not a logged, completed day.',
    };
  if (amount === null || coverage < FULL_COVERAGE)
    return {
      label: 'Insufficient information',
      reason:
        'Some logged nutrient values are unknown; no complete total is available.',
    };
  if (!goal)
    return {
      label: 'Insufficient information',
      reason: 'No selected target was effective on this day.',
    };
  const { lower, upper } = goalBounds(goal);
  if (upper !== null && amount > upper)
    return {
      label: 'Above selected upper target',
      reason: 'Recorded total is greater than the selected upper bound.',
    };
  if (lower !== null && amount < lower)
    return {
      label: 'Below selected target',
      reason: 'Recorded total is less than the selected lower bound.',
    };
  return {
    label: 'Within selected range',
    reason:
      'Recorded total meets the selected minimum, maximum or range. More is not necessarily better.',
  };
}

export function buildInsightDays(
  range: InsightRange,
  entries: DiaryEntry[],
  statuses: DayStatus[],
  profiles: GoalProfile[],
) {
  const grouped = new Map<string, DiaryEntry[]>();
  for (const entry of entries) {
    const day = grouped.get(entry.localDate) ?? [];
    day.push(entry);
    grouped.set(entry.localDate, day);
  }
  const statusMap = new Map(
    statuses.map((status) => [status.localDate, status.status]),
  );
  return rangeDates(range).map((date) => {
    const recorded = grouped.get(date) ?? [];
    return {
      date,
      status: !recorded.length
        ? ('unlogged' as const)
        : statusMap.get(date) === 'complete'
          ? ('complete' as const)
          : ('partial' as const),
      summary: summarizeEntries(recorded),
      goal: applicableGoals(profiles, date),
    };
  });
}
export type InsightDay = ReturnType<typeof buildInsightDays>[number];

export function summarizeInsightNutrient(
  days: InsightDay[],
  id: NutrientId,
  targetsEnabled: boolean,
) {
  const included = days.filter((day) => day.status === 'complete');
  const n = included.length;
  const knownSum = included.reduce(
    (sum, day) => sum + (day.summary.known[id] ?? 0),
    0,
  );
  const knownDays = included.filter(
    (day) => day.summary.known[id] !== null,
  ).length;
  const fullDays = included.filter(
    (day) => day.summary.coverage[id] >= FULL_COVERAGE,
  ).length;
  const mass = included.reduce((sum, day) => sum + day.summary.mass, 0);
  const coverage =
    mass > 0
      ? included.reduce(
          (sum, day) => sum + day.summary.coverage[id] * day.summary.mass,
          0,
        ) / mass
      : 0;
  const average = n > 0 && knownDays === n ? knownSum / n : null;
  const complete = n > 0 && fullDays === n && average !== null;
  const comparisons = included.map((day) => ({
    date: day.date,
    ...classifyIntake(
      day.summary.known[id],
      day.summary.coverage[id],
      true,
      day.goal?.goals[id] ?? null,
      targetsEnabled,
    ),
  }));
  const allTargets =
    targetsEnabled && n > 0 && included.every((day) => day.goal?.goals[id]);
  const bounds = included.map((day) =>
    day.goal?.goals[id]
      ? goalBounds(day.goal.goals[id]!)
      : { lower: null, upper: null },
  );
  const meanBound = (key: 'lower' | 'upper') =>
    allTargets && bounds.every((bound) => bound[key] !== null)
      ? bounds.reduce((sum, bound) => sum + bound[key]!, 0) / n
      : null;
  const lower = meanBound('lower'),
    upper = meanBound('upper');
  // Averages alone can hide individual days on opposite sides of their targets.
  return {
    n,
    knownSum: knownDays > 0 ? knownSum : null,
    knownDays,
    fullDays,
    coverage,
    average,
    complete,
    comparisons,
    allTargets,
    lower,
    upper,
    lowerDifference: complete && lower !== null ? average! - lower : null,
    upperDifference: complete && upper !== null ? average! - upper : null,
  };
}

export function macroDistribution(days: InsightDay[]) {
  const complete = days.filter((day) => day.status === 'complete');
  const ids = ['1003', '1005', '1004'] as const;
  if (
    !complete.length ||
    complete.some((day) =>
      ids.some(
        (id) =>
          day.summary.known[id] === null ||
          day.summary.coverage[id] < FULL_COVERAGE,
      ),
    )
  )
    return null;
  const values = ids.map((id, index) => ({
    id,
    grams: complete.reduce((sum, day) => sum + day.summary.known[id]!, 0),
    factor: index === 2 ? 9 : 4,
  }));
  const total = values.reduce(
    (sum, value) => sum + value.grams * value.factor,
    0,
  );
  if (total === 0) return null;
  return values.map((value) => ({
    ...value,
    percent: ((value.grams * value.factor) / total) * 100,
  }));
}
