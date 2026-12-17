import { Blob as NodeBlob } from 'node:buffer';
import { webcrypto } from 'node:crypto';
import 'fake-indexeddb/auto';
import { db } from '../src/data/database';
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(async () => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  await Promise.all(db.tables.map((table) => table.clear()));
});
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

Object.defineProperty(globalThis, 'Blob', {
  value: NodeBlob,
  configurable: true,
});
Object.defineProperty(globalThis, 'crypto', {
  value: webcrypto,
  configurable: true,
});
