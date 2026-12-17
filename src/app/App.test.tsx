import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  defaultPreferences,
  PREFERENCES_KEY,
  savePreferences,
} from '@/lib/preferences';
import { App } from './App';
import { db } from '@/data/database';
import { ErrorBoundary } from './error-boundary';

beforeEach(() => {
  window.history.replaceState({}, '', '/');
});

describe('working application shell', () => {
  it('supports skipping optional onboarding and shows unknown intake honestly', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: /Welcome to your/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Skip for now/ }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Today.' }),
    ).toBeInTheDocument();
    expect(await screen.findAllByLabelText('No recorded intake')).toHaveLength(
      4,
    );
    expect(
      screen.queryByRole('heading', { name: 'Calories' }),
    ).not.toBeInTheDocument();
    expect((await db.preferences.get('user'))?.value.onboarded).toBe(true);
  });
  it('saves optional targets, theme, and exclusions', async () => {
    window.history.replaceState({}, '', '/settings');
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(
      await screen.findByLabelText('Appearance'),
      'dark',
    );
    await user.type(
      screen.getByLabelText('Allergies or ingredients to exclude'),
      'Peanuts',
    );
    await user.click(
      screen.getByRole('checkbox', { name: /Save my own daily targets/ }),
    );
    await user.type(screen.getByLabelText('Protein (g)'), '70');
    await user.click(screen.getByRole('button', { name: 'Save preferences' }));
    expect(
      await screen.findByText('Your preferences are saved on this device.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe('dark'),
    );
    const saved = (await db.preferences.get('user'))!.value;
    expect(saved.targets.protein).toBe(70);
    expect(saved.exclusions).toBe('Peanuts');
  });
  it('preserves corrupt settings and explains session-only fallback', async () => {
    localStorage.setItem(PREFERENCES_KEY, '{broken');
    render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your stored copy has been preserved',
    );
    await userEvent.click(
      await screen.findByRole('button', { name: /Skip for now/ }),
    );
    expect(localStorage.getItem(PREFERENCES_KEY)).toBe('{broken');
  });
  it('opens a real local food picker without writing an entry', async () => {
    savePreferences({ ...defaultPreferences, onboarded: true });
    render(<App />);
    await userEvent.click(
      (await screen.findAllByRole('button', { name: 'Add food' }))[0]!,
    );
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      'Add food to your day',
    );
    await userEvent.click(
      await screen.findByRole('link', { name: /Open food catalog/ }),
    );
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Food Search' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('searchbox')).toBeInTheDocument();
  });
  it('shows a recoverable error without clearing settings', () => {
    function Broken() {
      throw new Error('test-only simulated render failure');
      return null;
    }
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    localStorage.setItem(PREFERENCES_KEY, 'preserve');
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    );
    expect(
      screen.getByRole('heading', { name: 'This page couldn’t load.' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Reload NutriLens' }),
    ).toBeInTheDocument();
    expect(localStorage.getItem(PREFERENCES_KEY)).toBe('preserve');
  });
});
