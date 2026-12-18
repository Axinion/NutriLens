import type { Recommendation } from './recommendations';
import type { GoalProfile } from '../data/diary-models';
import { registry, type NutrientId } from '../data/models';
import { displayNutrient } from './nutrients';
import { goalCaption } from './diary';
import { grokContextSchema, type GrokContext } from './grok-contract';

export function explanationOptions(items: Recommendation[]) {
  // No user labels, free-text notes, allergy reviews, profile or raw diary entries.
  return items
    .filter((item) => item.food.provider === 'usda')
    .slice(0, 4)
    .map((item, index) => {
      const ref = `c${index}`;
      const texts = [
        `${item.portion.grams} g of this USDA food is a planning option, not a prescribed serving.`,
        ...item.differences
          .slice(0, 6)
          .map(
            (difference) =>
              `${registry[difference.id].label}: portion difference ${difference.difference > 0 ? '+' : ''}${displayNutrient(difference.id, difference.difference)}; recorded-day comparison ${displayNutrient(difference.id, difference.before)} → ${displayNutrient(difference.id, difference.after)}. ${difference.upperWorsening > 0 ? 'Uses more selected upper-bound allowance; penalized by the local ranker.' : difference.objective && difference.distanceAfter < difference.distanceBefore ? 'Closer to the selected bound.' : 'No credited improvement for this field.'}`,
          ),
        'Other nutrients may be unknown. Coverage is a data heuristic; no medical or allergy suitability is inferred.',
      ];
      return {
        ref,
        name: item.food.name,
        sourceId: item.food.sourceId,
        release: item.food.release,
        facts: texts.map((text, i) => ({ id: `${ref}.f${i}`, text })),
      };
    });
}
export function summaryOptions(
  items: Recommendation[],
  goal: GoalProfile | null,
) {
  const first = items[0];
  if (!first || !goal) return [];
  return first.differences
    .filter((difference) => difference.objective)
    .map((difference) => {
      const id: NutrientId = difference.id;
      return {
        nutrientId: id,
        text: `${registry[id].label}: recorded baseline ${displayNutrient(id, difference.before)}; selected target ${goalCaption(goal.goals[id]!, registry[id].unit)}. Required baseline fields are known; this does not establish actual full-day intake.`,
      };
    });
}
export function explanationContext(
  mode: GrokContext['mode'],
  candidates: GrokContext['candidates'],
  summary: GrokContext['summary'],
) {
  return grokContextSchema.parse({ version: 1, mode, candidates, summary });
}
