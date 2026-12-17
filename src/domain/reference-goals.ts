import references from '@/data/adult-references.json';
import { goalSchema } from '@/data/diary-models';
import type { GoalMap } from '@/data/diary-models';
import { nutrientIds, registry } from '@/data/models';
import type { NutrientId } from '@/data/models';

export function adultReferenceGoals(
  ageBand: string,
  lifeStage: string,
): GoalMap {
  if (ageBand !== '19-50' || lifeStage !== 'general-adult')
    throw new Error(
      'Reference context must be a general adult aged 19–50. Other ages, pregnancy/lactation and clinical diets are not supported. Leave targets unset or choose manual targets.',
    );
  const goals: GoalMap = {};
  for (const value of references.values) {
    const id = value.nutrientId as NutrientId;
    if (!nutrientIds.includes(id) || registry[id].unit !== value.unit)
      throw new Error('Reference nutrient unit mismatch.');
    goals[id] = goalSchema.parse({
      kind: 'minimum',
      min: value.rda,
      max: null,
      upperLimit: value.upperLimit,
      source: 'nih-dri',
      referenceVersion: references.version,
      referenceUrl: value.sourceUrl,
    });
  }
  return goals;
}
