import { z } from 'zod';
import { db, type NutriLensDB } from './database';
import {
  dateSchema,
  diaryEntrySchema,
  goalProfileSchema,
} from './diary-models';
import {
  buildInsightDays,
  rangeDates,
  type InsightRange,
} from '@/domain/insights';

const statusSchema = z
  .object({
    localDate: dateSchema,
    status: z.enum(['unlogged', 'partial', 'complete']),
    updatedAt: z.iso.datetime(),
  })
  .strict();

// One consistent, readonly snapshot: this never marks days complete or edits goals.
export async function readInsightDays(
  range: InsightRange,
  database: NutriLensDB = db,
) {
  rangeDates(range);
  return database.transaction(
    'r',
    database.diaryEntries,
    database.dayStatuses,
    database.goalProfiles,
    async () => {
      const entries = (
        await database.diaryEntries
          .where('localDate')
          .between(range.start, range.end, true, true)
          .toArray()
      ).map((entry) => diaryEntrySchema.parse(entry));
      const statuses = (
        await database.dayStatuses
          .where('localDate')
          .between(range.start, range.end, true, true)
          .toArray()
      ).map((status) => statusSchema.parse(status));
      const profiles = (await database.goalProfiles.toArray()).map((profile) =>
        goalProfileSchema.parse(profile),
      );
      return buildInsightDays(range, entries, statuses, profiles);
    },
  );
}
