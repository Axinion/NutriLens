/// <reference lib="webworker" />
import { FoodSearchIndex } from '@/data/search';
import type { SearchDocument, SearchParams } from '@/data/search';
import type { FoodUsage } from '@/data/models';
let engine: FoodSearchIndex | null = null;
self.onmessage = (
  event: MessageEvent<
    | { type: 'init'; foods: SearchDocument[] }
    | {
        type: 'query';
        requestId: number;
        params: SearchParams;
        usage: Record<string, FoodUsage>;
      }
  >,
) => {
  try {
    const message = event.data;
    if (message.type === 'init') {
      const start = performance.now();
      engine = new FoodSearchIndex(message.foods);
      self.postMessage({
        type: 'ready',
        indexMilliseconds: performance.now() - start,
      });
    } else {
      if (!engine) throw new Error('Search index is not ready.');
      self.postMessage({
        type: 'result',
        requestId: message.requestId,
        query: message.params.query,
        ...engine.query(message.params, message.usage),
      });
    }
  } catch {
    self.postMessage({
      type: 'error',
      message: 'The local search index could not load. Retry this page.',
    });
  }
};
