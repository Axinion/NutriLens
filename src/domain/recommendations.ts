import type { Food, FoodUsage, NutrientId } from '@/data/models';
import type {
  DiaryEntry,
  GoalProfile,
  NutrientGoal,
} from '@/data/diary-models';
import type {
  CoachSettings,
  FoodReview,
  RecommendationFeedback,
} from '@/data/coach-models';
import type { InsightDay } from './insights';
import { FULL_COVERAGE, goalBounds } from './insights';
import { summarizeEntries } from './diary';
import { moveDate } from './dates';
import { scaleNutrients } from './nutrients';

export const RANKER_VERSION = '1.0.0';
export const RANKING_LIMITS = {
  minGain: 0.001,
  repeatPenalty: 0.04,
  familiarBonus: 0.01,
  maxResults: 4,
  minGrams: 0.1,
  maxGrams: 500,
} as const;
export type CoachMode = 'addition' | 'swap' | 'compare';
export type RankingSelection = {
  mode: CoachMode;
  entryId: string;
  foodId: string;
  grams: number;
  anchorId: string;
  objectives: NutrientId[];
};
export type RankContext = {
  date: string;
  entries: DiaryEntry[];
  complete: boolean;
  goal: GoalProfile | null;
  enabled: boolean;
  diet: 'no-preference' | 'vegetarian' | 'vegan';
  exclusionNotes: string;
  foods: Food[];
  recentCounts: Record<string, number>;
  usage: FoodUsage[];
  reviews: FoodReview[];
  feedback: RecommendationFeedback[];
  settings: CoachSettings;
};
export type PracticalPortion = {
  id: string;
  label: string;
  grams: number;
  source: string;
  quantity: number;
  sourceGrams: number;
  documented: boolean;
};
export type NutrientDifference = {
  id: NutrientId;
  baseline: number;
  candidate: number;
  difference: number;
  before: number;
  after: number;
  distanceBefore: number;
  distanceAfter: number;
  weight: number;
  objective: boolean;
  upperWorsening: number;
};
export type Recommendation = {
  id: string;
  mode: CoachMode;
  food: Food;
  portion: PracticalPortion;
  source: { food: Food; grams: number } | null;
  entry: DiaryEntry | null;
  differences: NutrientDifference[];
  goalIds: NutrientId[];
  gain: number;
  score: number;
  terms: {
    improvement: number;
    tradeoff: number;
    familiarity: number;
    repeat: number;
    diversity: number;
  };
  evidenceSource: string | null;
  evidence: {
    diet: FoodReview['diet'];
    allergensKnown: boolean;
    ingredientsKnown: boolean;
  };
  coverage: { fields: NutrientId[]; baseline: number; candidate: 1 };
  version: string;
};
export const normalizeTerm = (value: string) =>
  value
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase('en-US')
    .replace(/\s+/g, ' ');
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export const sameFood = (a: Food, b: Food) =>
  JSON.stringify(a) === JSON.stringify(b);
export function currentReview(food: Food, reviews: FoodReview[]) {
  return (
    reviews.find(
      (review) =>
        review.foodId === food.id && sameFood(review.foodSnapshot, food),
    ) ?? null
  );
}
export function effectiveDiet(
  saved: RankContext['diet'],
  filter: CoachSettings['diet'],
) {
  return saved === 'vegan' || filter === 'vegan'
    ? 'vegan'
    : saved === 'vegetarian' || filter === 'vegetarian'
      ? 'vegetarian'
      : 'all';
}
export function eligibleFood(
  food: Food,
  context: Pick<RankContext, 'diet' | 'settings' | 'reviews' | 'usage'>,
) {
  const review = currentReview(food, context.reviews),
    diet = effectiveDiet(context.diet, context.settings.diet);
  if (diet === 'vegan' && review?.diet !== 'vegan') return false;
  if (
    diet === 'vegetarian' &&
    review?.diet !== 'vegan' &&
    review?.diet !== 'vegetarian'
  )
    return false;
  if (
    context.settings.preferredOnly &&
    !context.usage.some((usage) => usage.foodId === food.id && usage.favorite)
  )
    return false;
  if (context.settings.allergySensitive && !review?.allergensKnown)
    return false;
  const exclusions = context.settings.excludedTerms.map(normalizeTerm);
  if (exclusions.length) {
    if (!review?.ingredientsKnown || !review.allergensKnown) return false;
    const declared = [...review.ingredients, ...review.allergens].map(
      normalizeTerm,
    );
    if (
      declared.some((term) =>
        exclusions.some(
          (excluded) => term.includes(excluded) || excluded.includes(term),
        ),
      )
    )
      return false;
  }
  return true;
}
const validGrams = (grams: number | null): grams is number =>
  grams !== null &&
  Number.isFinite(grams) &&
  grams >= RANKING_LIMITS.minGrams &&
  grams <= RANKING_LIMITS.maxGrams;
export function practicalPortions(
  food: Food,
  usage: FoodUsage | undefined,
  review: FoodReview | null,
): PracticalPortion[] {
  const result: PracticalPortion[] = food.portions
    .filter((portion) => validGrams(portion.grams))
    .map((portion) => ({
      ...portion,
      grams: portion.grams!,
      sourceGrams: portion.grams!,
      quantity: 1,
      documented: true,
    }));
  if (usage && usage.lastLoggedAt !== undefined && validGrams(usage.usualGrams))
    result.unshift({
      id: 'usual',
      label: 'Your last logged amount',
      grams: usage.usualGrams,
      sourceGrams: usage.usualGrams,
      quantity: 1,
      source: 'Your recorded portion; not a prescribed serving',
      documented: false,
    });
  if (review?.portion)
    result.unshift({
      id: `review:${review.revision}`,
      ...review.portion,
      sourceGrams: review.portion.grams,
      quantity: 1,
      source: `Your measured portion · ${review.source}`,
      documented: false,
    });
  return result.filter(
    (portion, index) =>
      result.findIndex(
        (other) =>
          other.grams === portion.grams && other.label === portion.label,
      ) === index,
  );
}
export const comparableMeasure = (label: string) =>
  normalizeTerm(label)
    .replace(/^1(?:\.0+)?\s+/, '')
    .replace(/[,()]/g, '')
    .replace(/\s+/g, ' ');
export const isComparableMeasure = (label: string) =>
  !/\b(serving|portion|label)\b/.test(normalizeTerm(label));
export function comparablePortions(
  source: Food,
  grams: number,
  anchorId: string,
  candidate: Food,
): PracticalPortion[] {
  const anchor = source.portions.find(
    (portion) => portion.id === anchorId && validGrams(portion.grams),
  );
  if (
    !anchor?.grams ||
    !isComparableMeasure(anchor.label) ||
    !source.preparation.length ||
    normalizeTerm(source.category) === 'custom foods' ||
    !validGrams(grams) ||
    candidate.id === source.id ||
    normalizeTerm(source.category) !== normalizeTerm(candidate.category) ||
    JSON.stringify([...source.preparation].sort()) !==
      JSON.stringify([...candidate.preparation].sort())
  )
    return [];
  const quantity = grams / anchor.grams;
  if (quantity <= 0 || quantity > 4) return [];
  return practicalPortions(candidate, undefined, null)
    .filter(
      (portion) =>
        isComparableMeasure(portion.label) &&
        comparableMeasure(portion.label) === comparableMeasure(anchor.label),
    )
    .map((portion) => ({
      ...portion,
      quantity,
      grams: portion.grams * quantity,
    }))
    .filter((portion) => validGrams(portion.grams));
}
export function nutrientDistance(value: number, goal: NutrientGoal) {
  const { lower, upper } = goalBounds(goal);
  const shortfall =
    lower !== null && lower > 0
      ? Math.min(1, Math.max(0, (lower - value) / lower))
      : 0;
  const excess =
    upper !== null && upper > 0 ? Math.max(0, (value - upper) / upper) : 0;
  return shortfall + excess;
}

export function rankRecommendations(
  context: RankContext,
  selection: RankingSelection,
): {
  items: Recommendation[];
  reason: string;
  considered: number;
  eligible: number;
  fields: NutrientId[];
} {
  const empty = (reason: string) => ({
    items: [],
    reason,
    considered: context.foods.length,
    eligible: 0,
    fields: [] as NutrientId[],
  });
  if (!context.enabled || !context.goal)
    return empty(
      'Enable selected targets to compare foods, or browse the local catalog without ranking.',
    );
  if (!context.complete || !context.entries.length)
    return empty(
      'A logged, completed day is needed. Review your diary before requesting planning comparisons; partial days are not a reason to compensate.',
    );
  if (
    context.exclusionNotes.trim() &&
    (context.settings.acknowledgedNotes !== context.exclusionNotes ||
      !context.settings.excludedTerms.length)
  )
    return empty(
      'Review your saved exclusion notes and save explicit exclusion terms in Coach filters before ranking.',
    );
  const objectives = [...new Set(selection.objectives)]
    .filter((id) => id !== '1008' && context.goal!.goals[id])
    .sort(cmp);
  if (!objectives.length)
    return empty(
      'Select at least one non-energy nutrient with a target effective on this day.',
    );
  const guards = (Object.keys(context.goal.goals) as NutrientId[]).filter(
    (id) =>
      id !== '1008' && goalBounds(context.goal!.goals[id]!).upper !== null,
  );
  const fields = [...new Set([...objectives, ...guards])].sort(cmp);
  const summary = summarizeEntries(
    [...context.entries].sort((a, b) => cmp(a.id, b.id)),
  );
  if (
    fields.some(
      (id) =>
        summary.known[id] === null || summary.coverage[id] < FULL_COVERAGE,
    )
  )
    return empty(
      'Insufficient nutrient coverage for selected goals or upper-bound checks. Unknown values cannot improve a ranking.',
    );
  const entry =
    selection.mode === 'swap'
      ? (context.entries.find((item) => item.id === selection.entryId) ?? null)
      : null;
  const source =
    selection.mode === 'swap'
      ? entry?.schemaVersion === 1
        ? { food: entry.foodSnapshot, grams: entry.grams }
        : null
      : selection.mode === 'compare'
        ? context.foods.find((food) => food.id === selection.foodId)
        : null;
  const original =
    source && 'food' in source
      ? source
      : source
        ? { food: source, grams: selection.grams }
        : null;
  if (selection.mode !== 'addition' && !original)
    return empty(
      'Choose an available food portion to compare. Recipe swaps require ingredient-level evidence and are not ranked.',
    );
  if (
    original &&
    !original.food.portions.some(
      (portion) =>
        portion.id === selection.anchorId && validGrams(portion.grams),
    )
  )
    return empty(
      'Choose a documented comparable measure from the source food. No gram-only meal equivalence is assumed.',
    );
  if (
    original &&
    (!original.food.preparation.length ||
      normalizeTerm(original.food.category) === 'custom foods' ||
      !isComparableMeasure(
        original.food.portions.find(
          (portion) => portion.id === selection.anchorId,
        )!.label,
      ))
  )
    return empty(
      'Source preparation or a comparable physical measure is unknown. Generic label servings and equal grams are not assumed equivalent.',
    );
  if (original && !validGrams(original.grams))
    return empty(
      'Choose a practical comparison portion between 0.1 and 500 g.',
    );
  const old = original
    ? scaleNutrients(original.food.nutrients, original.grams)
    : null;
  if (old && fields.some((id) => old[id] === null))
    return empty(
      'The source portion is missing a required nutrient. No unfair missing-field comparison is made.',
    );
  const usage = new Map(context.usage.map((item) => [item.foodId, item]));
  const dismissed = new Set(
    context.feedback
      .filter(
        (item) =>
          item.localDate === context.date &&
          item.mode === selection.mode &&
          item.value === 'dismissed',
      )
      .map((item) => item.foodId),
  );
  const candidates: Recommendation[] = [];
  let eligible = 0;
  for (const food of [...context.foods].sort((a, b) => cmp(a.id, b.id))) {
    if (
      dismissed.has(food.id) ||
      !eligibleFood(food, context) ||
      fields.some((id) => food.nutrients[id] === null)
    )
      continue;
    const review = currentReview(food, context.reviews);
    const portions = original
      ? comparablePortions(
          original.food,
          original.grams,
          selection.anchorId,
          food,
        )
      : practicalPortions(food, usage.get(food.id), review);
    if (!portions.length) continue;
    eligible++;
    let best: Recommendation | null = null;
    for (const portion of portions) {
      const values = scaleNutrients(food.nutrients, portion.grams);
      const differences = fields.map((id): NutrientDifference => {
        const goal = context.goal!.goals[id]!,
          before =
            summary.known[id]! + (selection.mode === 'compare' ? old![id]! : 0),
          baseline = old?.[id] ?? 0,
          candidate = values[id]!,
          after = Math.max(0, before - baseline + candidate);
        return {
          id,
          baseline,
          candidate,
          difference: candidate - baseline,
          before,
          after,
          distanceBefore: nutrientDistance(before, goal),
          distanceAfter: nutrientDistance(after, goal),
          weight: context.settings.weights[id] ?? 1,
          objective: objectives.includes(id),
          upperWorsening: goalBounds(goal).upper
            ? Math.max(0, (after - before) / goalBounds(goal).upper!)
            : 0,
        };
      });
      const improvement = differences
        .filter((item) => item.objective)
        .reduce(
          (sum, item) =>
            sum +
            item.weight * Math.min(1, item.distanceBefore - item.distanceAfter),
          0,
        );
      const tradeoff =
        context.settings.tradeoffPenalty *
        differences.reduce(
          (sum, item) => sum + item.weight * item.upperWorsening,
          0,
        );
      const gain = improvement - tradeoff;
      if (
        gain <= RANKING_LIMITS.minGain ||
        !differences.some(
          (item) => item.objective && item.distanceBefore > item.distanceAfter,
        )
      )
        continue;
      const lastWeek =
        context.date < '1900-01-07' ? '1900-01-01' : moveDate(context.date, -6);
      const repeats =
        context.feedback.filter(
          (item) =>
            item.foodId === food.id &&
            item.localDate >= lastWeek &&
            item.localDate < context.date,
        ).length + (context.recentCounts[food.id] ?? 0);
      const familiarity =
        context.settings.familiar &&
        (usage.get(food.id)?.favorite ||
          usage.get(food.id)?.lastLoggedAt !== undefined)
          ? RANKING_LIMITS.familiarBonus
          : 0;
      const repeat = Math.min(0.2, repeats * RANKING_LIMITS.repeatPenalty);
      const score = gain + familiarity - repeat;
      if (score <= RANKING_LIMITS.minGain) continue;
      const result: Recommendation = {
        id: `${selection.mode}:${food.id}:${portion.id}`,
        mode: selection.mode,
        food,
        portion,
        source: original,
        entry,
        differences,
        goalIds: objectives,
        gain,
        score,
        terms: { improvement, tradeoff, familiarity, repeat, diversity: 0 },
        evidenceSource: review?.source ?? null,
        evidence: {
          diet: review?.diet ?? 'unknown',
          allergensKnown: review?.allergensKnown ?? false,
          ingredientsKnown: review?.ingredientsKnown ?? false,
        },
        coverage: {
          fields,
          baseline: Math.min(...fields.map((id) => summary.coverage[id])),
          candidate: 1,
        },
        version: RANKER_VERSION,
      };
      if (
        !best ||
        result.score > best.score ||
        (result.score === best.score && cmp(result.id, best.id) < 0)
      )
        best = result;
    }
    if (best) candidates.push(best);
  }
  const items: Recommendation[] = [];
  while (candidates.length && items.length < RANKING_LIMITS.maxResults) {
    const sorted = candidates
      .map((item) => {
        const diversity =
          selection.mode === 'addition'
            ? items.filter(
                (previous) => previous.food.category === item.food.category,
              ).length * context.settings.diversityPenalty
            : 0;
        return {
          ...item,
          score: item.score - diversity,
          terms: { ...item.terms, diversity },
        };
      })
      .sort(
        (a, b) =>
          b.score - a.score ||
          cmp(a.food.id, b.food.id) ||
          cmp(a.portion.id, b.portion.id),
      );
    const best = sorted[0]!;
    if (best.score <= RANKING_LIMITS.minGain) break;
    items.push(best);
    candidates.splice(
      candidates.findIndex((item) => item.id === best.id),
      1,
    );
  }
  return {
    items,
    reason: items.length
      ? ''
      : 'No sufficiently supported improvement matched these portions and filters. Browse local foods or review evidence; nothing is changed automatically.',
    considered: context.foods.length,
    eligible,
    fields,
  };
}

export function recurringPatterns(
  days: InsightDay[],
  objectives: NutrientId[],
) {
  return [...new Set(objectives)]
    .filter((id) => id !== '1008')
    .map((id) => {
      const comparable = days.filter(
        (day) =>
          day.status === 'complete' &&
          day.goal?.goals[id] &&
          day.summary.known[id] !== null &&
          day.summary.coverage[id] >= FULL_COVERAGE,
      );
      const below = comparable.filter((day) => {
        const lower = goalBounds(day.goal!.goals[id]!).lower;
        return lower !== null && day.summary.known[id]! < lower;
      }).length;
      const above = comparable.filter((day) => {
        const upper = goalBounds(day.goal!.goals[id]!).upper;
        return upper !== null && day.summary.known[id]! > upper;
      }).length;
      return {
        id,
        comparable: comparable.length,
        complete: days.filter((day) => day.status === 'complete').length,
        calendar: days.length,
        below,
        above,
        recurring: comparable.length >= 3 && (below >= 2 || above >= 2),
      };
    });
}
