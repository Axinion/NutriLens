import { useEffect, useRef, useState } from 'react';
import type { FoodUsage } from '@/data/models';
import { FoodSearchIndex } from '@/data/search';
import type {
  SearchDocument,
  SearchParams,
  SearchResponse,
} from '@/data/search';

type SearchState = SearchResponse & {
  loading: boolean;
  error: string | null;
  indexMilliseconds: number;
  completedQuery: string;
};
export function useFoodSearch(
  foods: SearchDocument[],
  params: SearchParams,
  usage: Record<string, FoodUsage>,
) {
  const [state, setState] = useState<SearchState>({
    ids: [],
    total: 0,
    milliseconds: 0,
    indexMilliseconds: 0,
    completedQuery: '',
    loading: true,
    error: null,
  });
  const [ready, setReady] = useState(0);
  const worker = useRef<Worker | null>(null);
  const fallback = useRef<FoodSearchIndex | null>(null);
  const request = useRef(0);
  useEffect(() => {
    request.current++;
    setState((old) => ({ ...old, loading: true, error: null }));
    if (typeof Worker === 'undefined') {
      const start = performance.now();
      fallback.current = new FoodSearchIndex(foods);
      setState((old) => ({
        ...old,
        indexMilliseconds: performance.now() - start,
      }));
      setReady((value) => value + 1);
      return;
    }
    const instance = new Worker(
      new URL('../workers/search.worker.ts', import.meta.url),
      { type: 'module' },
    );
    worker.current = instance;
    instance.onmessage = (
      event: MessageEvent<{
        type: string;
        requestId?: number;
        ids?: string[];
        total?: number;
        milliseconds?: number;
        indexMilliseconds?: number;
        message?: string;
        query?: string;
      }>,
    ) => {
      const data = event.data;
      if (data.type === 'ready') {
        setState((old) => ({
          ...old,
          indexMilliseconds: data.indexMilliseconds ?? 0,
        }));
        setReady((value) => value + 1);
      }
      if (data.type === 'result' && data.requestId === request.current)
        setState((old) => ({
          ...old,
          ids: data.ids ?? [],
          total: data.total ?? 0,
          milliseconds: data.milliseconds ?? 0,
          completedQuery: data.query ?? '',
          loading: false,
          error: null,
        }));
      if (data.type === 'error')
        setState((old) => ({
          ...old,
          error: data.message ?? 'Search failed.',
          loading: false,
        }));
    };
    instance.onerror = () =>
      setState((old) => ({
        ...old,
        error: 'Search could not start. Reload this page to retry.',
        loading: false,
      }));
    instance.postMessage({ type: 'init', foods });
    return () => {
      instance.terminate();
      if (worker.current === instance) worker.current = null;
    };
  }, [foods]);
  useEffect(() => {
    if (!ready) return;
    const id = ++request.current;
    setState((old) => ({ ...old, loading: true }));
    const timer = window.setTimeout(() => {
      if (worker.current)
        worker.current.postMessage({
          type: 'query',
          requestId: id,
          params,
          usage,
        });
      else if (fallback.current)
        setState((old) => ({
          ...old,
          ...fallback.current!.query(params, usage),
          completedQuery: params.query,
          loading: false,
        }));
    }, 180);
    return () => clearTimeout(timer);
  }, [params, usage, ready]);
  return state;
}
