import type { Page } from '@playwright/test';
import type { Preferences } from '../../src/lib/preferences';

export async function storedPreferences(
  page: Page,
): Promise<Preferences | null> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('nutrilens-local');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const read = database
            .transaction('preferences')
            .objectStore('preferences')
            .get('user');
          read.onsuccess = () => {
            resolve(read.result?.value ?? null);
            database.close();
          };
          read.onerror = () => {
            reject(read.error);
            database.close();
          };
        };
      }),
  );
}

export async function databaseCounts(
  page: Page,
): Promise<Record<string, number>> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('nutrilens-local');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result,
            counts: Record<string, number> = {};
          const names = [
            'foods',
            'catalogs',
            'entrySnapshots',
            'diaryEntries',
            'dayStatuses',
            'goalProfiles',
            'recipes',
            'recipeRevisions',
            'mealTemplates',
            'coachSettings',
            'foodReviews',
            'recommendationFeedback',
          ];
          const transaction = database.transaction(names);
          for (const name of names) {
            const read = transaction.objectStore(name).count();
            read.onsuccess = () => {
              counts[name] = read.result;
            };
          }
          transaction.oncomplete = () => {
            resolve(counts);
            database.close();
          };
          transaction.onerror = () => {
            reject(transaction.error);
            database.close();
          };
        };
      }),
  );
}

export async function storedRecords<T>(
  page: Page,
  table: string,
): Promise<T[]> {
  return page.evaluate(
    (name) =>
      new Promise<T[]>((resolve, reject) => {
        const request = indexedDB.open('nutrilens-local');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const tx = database.transaction(name);
          const read = tx.objectStore(name).getAll();
          tx.oncomplete = () => {
            resolve(read.result);
            database.close();
          };
          tx.onerror = () => {
            reject(tx.error);
            database.close();
          };
        };
      }),
    table,
  );
}
