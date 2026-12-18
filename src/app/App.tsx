import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { DiaryProvider, useDiary } from './diary-context';
import { DiaryPage, TodayPage } from '@/features/dashboard';
import { PreferencesProvider, usePreferences } from './preferences-context';
import { ErrorBoundary } from './error-boundary';
import { RecoveryBarrier } from './recovery-barrier';
import { Shell } from './shell';

const RecoveryPage = lazy(() =>
  import('@/features/recovery').then((module) => ({
    default: module.RecoveryPage,
  })),
);
const CoachPage = lazy(() =>
  import('@/features/coach').then((module) => ({ default: module.CoachPage })),
);
const InsightsPage = lazy(() =>
  import('@/features/insights').then((module) => ({
    default: module.InsightsPage,
  })),
);
const RecipesPage = lazy(() =>
  import('@/features/recipes').then((module) => ({
    default: module.RecipesPage,
  })),
);
const FoodSearchPage = lazy(() =>
  import('@/features/food-search').then((module) => ({
    default: module.FoodSearchPage,
  })),
);
const SettingsPage = lazy(() =>
  import('@/features/settings').then((module) => ({
    default: module.SettingsPage,
  })),
);
const OnboardingPage = lazy(() =>
  import('@/features/onboarding').then((module) => ({
    default: module.OnboardingPage,
  })),
);

function AppRoutes() {
  const { preferences } = usePreferences();
  const { date, setDate } = useDiary();
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route
          index
          element={
            preferences.onboarded ? (
              <TodayPage date={date} setDate={setDate} />
            ) : (
              <Navigate to="/welcome" replace />
            )
          }
        />
        <Route
          path="welcome"
          element={
            <Suspense
              key="welcome"
              fallback={
                <div className="route-loading" role="status">
                  Opening your space…
                </div>
              }
            >
              <OnboardingPage />
            </Suspense>
          }
        />
        <Route
          path="diary"
          element={<DiaryPage date={date} setDate={setDate} />}
        />
        <Route
          path="search"
          element={
            <Suspense
              key="search"
              fallback={
                <div className="route-loading" role="status">
                  Opening local food search…
                </div>
              }
            >
              <FoodSearchPage />
            </Suspense>
          }
        />
        <Route
          path="insights"
          element={
            <Suspense
              fallback={
                <div className="route-loading" role="status">
                  Reading your local diary…
                </div>
              }
            >
              <InsightsPage />
            </Suspense>
          }
        />
        <Route
          path="coach"
          element={
            <Suspense
              fallback={
                <div className="route-loading" role="status">
                  Opening local coach…
                </div>
              }
            >
              <CoachPage />
            </Suspense>
          }
        />
        <Route
          path="recipes"
          element={
            <Suspense
              fallback={
                <div className="route-loading" role="status">
                  Opening your recipe collection…
                </div>
              }
            >
              <RecipesPage />
            </Suspense>
          }
        />
        <Route
          path="recovery"
          element={
            <Suspense fallback={<div role="status">Opening recovery…</div>}>
              <RecoveryPage />
            </Suspense>
          }
        />
        <Route
          path="settings"
          element={
            <Suspense
              key="settings"
              fallback={
                <div className="route-loading" role="status">
                  Opening your space…
                </div>
              }
            >
              <SettingsPage />
            </Suspense>
          }
        />
        <Route
          path="*"
          element={
            <section className="card not-found">
              <h1>A little off the path.</h1>
              <p>This page doesn’t exist. Your space is still here.</p>
              <Button asChild>
                <Link to="/">Back to Today</Link>
              </Button>
            </section>
          }
        />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <RecoveryBarrier>
        <PreferencesProvider>
          <BrowserRouter>
            <DiaryProvider>
              <AppRoutes />
            </DiaryProvider>
          </BrowserRouter>
        </PreferencesProvider>
      </RecoveryBarrier>
    </ErrorBoundary>
  );
}
