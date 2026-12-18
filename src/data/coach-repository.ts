import { z } from 'zod';
import { db, type NutriLensDB } from './database';
import {
  dateSchema,
  diaryEntrySchema,
  goalProfileSchema,
  mealSchema,
  type Meal,
} from './diary-models';
import { preferencesSchema, defaultPreferences } from '@/lib/preferences';
import { stripStorage } from './food-repository';
import {
  coachSettingsSchema,
  defaultCoachSettings,
  feedbackSchema,
  foodReviewSchema,
  type CoachSettings,
  type FoodReview,
} from './coach-models';
import { applicableGoals } from '@/domain/diary';
import { buildInsightDays } from '@/domain/insights';
import { moveDate } from '@/domain/dates';
import {
  currentReview,
  rankRecommendations,
  sameFood,
  type RankContext,
  type RankingSelection,
  type Recommendation,
} from '@/domain/recommendations';
import { diaryRepository } from './diary-repository';

const statusSchema = z
  .object({
    localDate: dateSchema,
    status: z.enum(['unlogged', 'partial', 'complete']),
    updatedAt: z.iso.datetime(),
  })
  .strict();
const usageSchema = z
  .object({
    foodId: z.string(),
    favorite: z.boolean(),
    lastViewedAt: z.number().finite().nullable(),
    usualGrams: z.number().finite().positive().nullable(),
    lastLoggedAt: z.number().finite().optional(),
  })
  .strict();
const tables = (database: NutriLensDB) => [
  database.foods,
  database.diaryEntries,
  database.dayStatuses,
  database.goalProfiles,
  database.preferences,
  database.foodUsage,
  database.coachSettings,
  database.foodReviews,
  database.recommendationFeedback,
];
export async function readCoachState(date: string, database: NutriLensDB = db) {
  dateSchema.parse(date);
  const start = date < '1900-01-07' ? '1900-01-01' : moveDate(date, -6);
  return database.transaction('r', tables(database), async () => {
    const foods = (await database.foods.toArray()).map(stripStorage);
    const allEntries = (
      await database.diaryEntries
        .where('localDate')
        .between(start, date, true, true)
        .toArray()
    ).map((entry) => diaryEntrySchema.parse(entry));
    const entries = allEntries.filter((entry) => entry.localDate === date);
    const statuses = (
      await database.dayStatuses
        .where('localDate')
        .between(start, date, true, true)
        .toArray()
    ).map((status) => statusSchema.parse(status));
    const profiles = (await database.goalProfiles.toArray()).map((profile) =>
      goalProfileSchema.parse(profile),
    );
    const preferences = preferencesSchema.parse(
      (await database.preferences.get('user'))?.value ?? defaultPreferences,
    );
    const settings = coachSettingsSchema.parse(
      (await database.coachSettings.get('user')) ?? defaultCoachSettings,
    );
    const reviews = (await database.foodReviews.toArray()).map((review) =>
      foodReviewSchema.parse(review),
    );
    const feedback = (
      await database.recommendationFeedback
        .where('localDate')
        .between(start, date, true, true)
        .toArray()
    ).map((item) => feedbackSchema.parse(item));
    const usage = (await database.foodUsage.toArray()).map((item) =>
      usageSchema.parse(item),
    );
    const recentCounts: Record<string, number> = {};
    for (const entry of allEntries)
      recentCounts[entry.foodId] = (recentCounts[entry.foodId] ?? 0) + 1;
    const context: RankContext = {
      date,
      entries,
      complete:
        entries.length > 0 &&
        statuses.some(
          (status) => status.localDate === date && status.status === 'complete',
        ),
      goal: applicableGoals(profiles, date),
      enabled: preferences.targetsEnabled,
      diet: preferences.diet,
      exclusionNotes: preferences.exclusions,
      foods,
      recentCounts,
      usage: usage.map(({ lastLoggedAt, ...rest }) => ({
        ...rest,
        ...(lastLoggedAt === undefined ? {} : { lastLoggedAt }),
      })),
      reviews,
      feedback,
      settings,
    };
    return {
      context,
      preferences,
      statuses,
      days: buildInsightDays(
        { start, end: date },
        allEntries,
        statuses,
        profiles,
      ),
    };
  });
}
export type CoachState = Awaited<ReturnType<typeof readCoachState>>;
export async function saveCoachSettings(
  input: CoachSettings,
  database: NutriLensDB = db,
) {
  const valid = coachSettingsSchema.parse(input);
  return database.transaction('rw', database.coachSettings, async () => {
    const current = await database.coachSettings.get('user');
    if ((current?.revision ?? null) !== valid.revision)
      throw new Error(
        'Coach filters changed in another tab. Reopen filters and try again.',
      );
    const saved = { ...valid, revision: crypto.randomUUID() };
    await database.coachSettings.put(saved);
    return saved;
  });
}
export async function saveFoodReview(
  input: FoodReview,
  expected: string | null,
  database: NutriLensDB = db,
) {
  const valid = foodReviewSchema.parse(input);
  return database.transaction(
    'rw',
    database.foods,
    database.foodReviews,
    async () => {
      const current = await database.foodReviews.get(valid.foodId),
        food = await database.foods.get(valid.foodId);
      if (!food || !sameFood(stripStorage(food), valid.foodSnapshot))
        throw new Error(
          'The food source changed. Reopen the food and review its current evidence.',
        );
      if ((current?.revision ?? null) !== expected)
        throw new Error(
          'This review changed in another tab. Reopen it before saving.',
        );
      const saved = {
        ...valid,
        revision: crypto.randomUUID(),
        updatedAt: new Date().toISOString(),
      };
      await database.foodReviews.put(saved);
      return saved;
    },
  );
}
export async function removeFoodReview(
  review: FoodReview,
  database: NutriLensDB = db,
) {
  return database.transaction('rw', database.foodReviews, async () => {
    if (
      (await database.foodReviews.get(review.foodId))?.revision !==
      review.revision
    )
      throw new Error('This review changed. Reopen before removing it.');
    await database.foodReviews.delete(review.foodId);
  });
}
export async function saveFeedback(
  date: string,
  mode: RankingSelection['mode'],
  foodId: string,
  value: 'helpful' | 'dismissed',
  database: NutriLensDB = db,
) {
  const valid = feedbackSchema.parse({
    id: `${date}:${mode}:${foodId}`,
    localDate: date,
    mode,
    foodId,
    value,
    updatedAt: new Date().toISOString(),
  });
  await database.recommendationFeedback.put(valid);
}
export async function restoreDismissed(
  date: string,
  mode: RankingSelection['mode'],
  database: NutriLensDB = db,
) {
  dateSchema.parse(date);
  return database.transaction(
    'rw',
    database.recommendationFeedback,
    async () => {
      const items = await database.recommendationFeedback
        .where('[localDate+mode]')
        .equals([date, mode])
        .toArray();
      await database.recommendationFeedback.bulkDelete(
        items
          .filter((item) => item.value === 'dismissed')
          .map((item) => item.id),
      );
    },
  );
}
export function recommendationStamp(state: CoachState, item: Recommendation) {
  const c = state.context,
    food = c.foods.find((food) => food.id === item.food.id);
  return JSON.stringify({
    date: c.date,
    entries: [...c.entries].sort((a, b) => (a.id < b.id ? -1 : 1)),
    status: state.statuses.find((status) => status.localDate === c.date),
    goal: c.goal,
    preferences: state.preferences,
    settings: c.settings,
    food,
    review: food ? currentReview(food, c.reviews) : null,
    usage: c.usage.find((usage) => usage.foodId === item.food.id),
    feedback: c.feedback,
    recentCounts: c.recentCounts,
  });
}
export async function applyRecommendation(
  item: Recommendation,
  selection: RankingSelection,
  expectedStamp: string,
  meal: Meal,
  database: NutriLensDB = db,
) {
  if (selection.mode === 'compare')
    throw new Error(
      'Food-detail comparisons are previews only. Choose an actual diary entry to swap.',
    );
  mealSchema.parse(meal);
  return database.transaction('rw', tables(database), async () => {
    const state = await readCoachState(
      item.entry?.localDate ?? JSON.parse(expectedStamp).date,
      database,
    );
    if (recommendationStamp(state, item) !== expectedStamp)
      throw new Error(
        'Diary, targets, source, evidence or filters changed. Close this preview and review fresh suggestions.',
      );
    const fresh = rankRecommendations(
      {
        ...state.context,
        foods: state.context.foods.filter((food) => food.id === item.food.id),
      },
      selection,
    ).items.find((candidate) => candidate.id === item.id);
    if (!fresh || fresh.portion.grams !== item.portion.grams)
      throw new Error(
        'This comparison is no longer supported. Review fresh suggestions.',
      );
    const sourcePortion = fresh.food.portions.find(
      (portion) => portion.id === fresh.portion.id,
    );
    const destination = {
      grams: fresh.portion.grams,
      portionSnapshot: sourcePortion?.grams
        ? {
            id: sourcePortion.id,
            label: sourcePortion.label,
            grams: sourcePortion.grams,
            quantity: fresh.portion.quantity,
          }
        : null,
    };
    return fresh.entry
      ? diaryRepository.swap(fresh.entry, fresh.food, destination, database)
      : diaryRepository.add(
          fresh.food,
          { localDate: state.context.date, meal, ...destination },
          database,
        );
  });
}
