import Dexie from 'dexie';
import type {
  CoachSettings,
  FoodReview,
  RecommendationFeedback,
} from './coach-models';
import type { RecipeHeader, RecipeRevision } from './recipe-models';
import type { MealTemplate } from './template-models';
import type { DiaryEntry, DayStatus, GoalProfile } from './diary-models';
import type { Table } from 'dexie';
import type { Preferences } from '@/lib/preferences';
import type {
  EntrySnapshot,
  FoodUsage,
  InstalledCatalog,
  StoredFood,
} from './models';

export type PreferenceRecord = {
  id: 'user';
  value: Preferences;
  updatedAt: string;
};
export type MaintenanceState = {
  id: 'state';
  generation: string;
  pendingLegacyCleanup: boolean;
  operation: 'merge' | 'replace' | 'delete';
};
export class NutriLensDB extends Dexie {
  maintenance!: Table<MaintenanceState, string>;
  sessionGeneration: string | undefined;

  // Every ordinary write checks the generation in the SAME transaction.
  // An older tab (including its Undo and open forms) cannot resurrect data.
  write<T>(
    ...args: [...tables: (Table | Table[])[], scope: () => T | PromiseLike<T>]
  ): Promise<T> {
    const scope = args.pop() as () => T | PromiseLike<T>;
    return this.transaction(
      'rw',
      [...(args as (Table | Table[])[]).flat(), this.maintenance],
      async () => {
        const state = await this.maintenance.get('state');
        const generation = state?.generation ?? 'initial';
        this.sessionGeneration ??= generation;
        if (
          generation !== this.sessionGeneration ||
          state?.pendingLegacyCleanup
        )
          throw new Error(
            'Local data changed during recovery. Reload NutriLens before saving.',
          );
        return scope();
      },
    );
  }
  preferences!: Table<PreferenceRecord, string>;
  foods!: Table<StoredFood, string>;
  catalogs!: Table<InstalledCatalog, string>;
  foodUsage!: Table<FoodUsage, string>;
  entrySnapshots!: Table<EntrySnapshot, string>;
  diaryEntries!: Table<DiaryEntry, string>;
  dayStatuses!: Table<DayStatus, string>;
  goalProfiles!: Table<GoalProfile, string>;
  recipes!: Table<RecipeHeader, string>;
  recipeRevisions!: Table<RecipeRevision, string>;
  mealTemplates!: Table<MealTemplate, string>;
  coachSettings!: Table<CoachSettings, string>;
  foodReviews!: Table<FoodReview, string>;
  recommendationFeedback!: Table<RecommendationFeedback, string>;
  constructor(name = 'nutrilens-local') {
    super(name);
    // Keep v1 for migration testing. No food values are indexed.
    this.version(1).stores({ preferences: 'id' });
    this.version(2).stores({
      preferences: 'id',
      foods:
        'id, packId, provider, &[provider+sourceId], dataset, category, brand',
      catalogs: 'id, version, installedAt',
      foodUsage: 'foodId, lastViewedAt',
      entrySnapshots: 'id, localDate, [localDate+meal]',
    });
    this.version(3).stores({
      diaryEntries: 'id, localDate, [localDate+meal], foodId, createdAt',
      dayStatuses: 'localDate, status',
      goalProfiles: 'id, effectiveFrom, &sequence',
    });
    this.version(4).stores({
      recipes: 'id, updatedAt',
      recipeRevisions: 'id, recipeId, &[recipeId+number]',
      mealTemplates: 'id, updatedAt',
      diaryEntries:
        'id, localDate, [localDate+meal], foodId, createdAt, recipeId',
    });
    this.version(5).stores({
      coachSettings: 'id',
      foodReviews: 'foodId',
      recommendationFeedback: 'id, localDate, foodId, [localDate+mode]',
    });
    this.version(6).stores({ maintenance: 'id' });
    this.on('versionchange', () => this.close());
  }
}
export const db = new NutriLensDB();
