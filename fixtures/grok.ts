// Verified USDA fixtures, used only by tests. No fabricated production foods.
import rawFoods from './usda/foods.json' with { type: 'json' };
import type { Food } from '../src/data/models';
import { coachEntry, coachProfile } from './coach';
import { defaultCoachSettings } from '../src/data/coach-models';
import {
  rankRecommendations,
  type RankContext,
} from '../src/domain/recommendations';
import {
  explanationContext,
  explanationOptions,
  summaryOptions,
} from '../src/domain/coach-explanation';
export const grokBanana = rawFoods.find(
  (food) => food.id === 'usda:173944',
) as Food;
export const grokChickpeas = rawFoods.find(
  (food) => food.id === 'usda:173757',
) as Food;
export function grokFixture() {
  const profile = coachProfile();
  const state: RankContext = {
    date: '2026-03-08',
    complete: true,
    enabled: true,
    entries: [coachEntry(grokBanana)],
    goal: profile,
    diet: 'no-preference',
    exclusionNotes: '',
    foods: [grokBanana, grokChickpeas],
    usage: [],
    reviews: [],
    feedback: [],
    recentCounts: {},
    settings: structuredClone(defaultCoachSettings),
  };
  const items = rankRecommendations(state, {
    mode: 'addition',
    entryId: '',
    foodId: '',
    grams: 100,
    anchorId: '',
    objectives: ['1003', '1079'],
  }).items;
  const context = explanationContext('addition', explanationOptions(items), []);
  const focus = {
    explanations: context.candidates.map((item) => ({
      candidateRef: item.ref,
      focusFactIds: [item.facts[1]?.id ?? item.facts[0]!.id],
    })),
  };
  return {
    state,
    items,
    context,
    focus,
    summaries: summaryOptions(items, profile),
  };
}
