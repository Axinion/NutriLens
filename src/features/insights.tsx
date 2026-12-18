import { useState } from 'react';
import type { FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCheck,
  Info,
  Leaf,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useDiary } from '@/app/diary-context';
import { usePreferences } from '@/app/preferences-context';
import { readInsightDays } from '@/data/insights-repository';
import { nutrientIds, registry } from '@/data/models';
import type { NutrientId } from '@/data/models';
import {
  classifyIntake,
  FULL_COVERAGE,
  macroDistribution,
  periodRange,
  rangeDates,
  shiftRange,
  summarizeInsightNutrient,
  weekRange,
} from '@/domain/insights';
import type {
  InsightDay,
  InsightPeriod,
  InsightRange,
} from '@/domain/insights';
import { formatDate, localDate } from '@/domain/dates';
import { displayNutrient } from '@/domain/nutrients';
import { goalCaption } from '@/domain/diary';
import { InsightChart } from './insight-chart';

const percent = (value: number) => {
  const rounded = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 1,
  }).format(value * 100);
  if (value > 0 && rounded === '0') return '<0.1%';
  if (value < FULL_COVERAGE && rounded === '100') return '>99.9%';
  return `${rounded}%`;
};
const signed = (id: NutrientId, value: number) =>
  `${value > 0 ? '+' : ''}${displayNutrient(id, value)}`;
function amount(day: InsightDay, id: NutrientId) {
  if (day.status === 'unlogged') return 'Not logged';
  return (
    displayNutrient(id, day.summary.known[id]) +
    (day.summary.known[id] !== null && day.summary.coverage[id] < FULL_COVERAGE
      ? ' known subtotal'
      : '')
  );
}
function canShift(range: InsightRange, direction: -1 | 1) {
  try {
    shiftRange(range, direction);
    return true;
  } catch {
    return false;
  }
}

export function InsightsPage() {
  const { date, setDate } = useDiary();
  const { preferences } = usePreferences();
  const [range, setRange] = useState<InsightRange>(() =>
    periodRange(date, date < '1900-01-07' ? 'daily' : '7'),
  );
  const [draft, setDraft] = useState(range),
    [period, setPeriod] = useState<InsightPeriod>(
      date < '1900-01-07' ? 'daily' : '7',
    );
  const [selected, setSelected] = useState<NutrientId>('1003'),
    [showPartial, setShowPartial] = useState(false),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0);
  const nutrient =
    selected === '1008' && !preferences.showCalories ? '1003' : selected;
  const result = useLiveQuery(async () => {
    try {
      return {
        key: `${range.start}:${range.end}`,
        days: await readInsightDays(range),
        error: '',
      };
    } catch {
      return {
        key: `${range.start}:${range.end}`,
        days: null,
        error:
          'Your insights could not be read. Stored diary records have been preserved. Retry to read them again.',
      };
    }
  }, [range.start, range.end, retry]);
  const ready =
    result?.key === `${range.start}:${range.end}` ? result : undefined;
  const days = ready?.days;
  function apply(next: InsightRange, nextPeriod: InsightPeriod = 'custom') {
    try {
      rangeDates(next);
      setRange(next);
      setDraft(next);
      setPeriod(nextPeriod);
      setError('');
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'Choose a valid range.',
      );
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    apply(draft);
  }
  const complete = days?.filter((day) => day.status === 'complete').length ?? 0;
  const partial = days?.filter((day) => day.status === 'partial').length ?? 0;
  const summary = days
    ? summarizeInsightNutrient(days, nutrient, preferences.targetsEnabled)
    : null;
  const macros = days ? macroDistribution(days) : null;
  const ids = nutrientIds.filter(
    (id) => id !== '1008' || preferences.showCalories,
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">A LITTLE PERSPECTIVE</span>
          <h1>Insights</h1>
          <p>Your recorded patterns, with the context they deserve.</p>
        </div>
        <span className="status-tag">
          <Leaf size={14} aria-hidden="true" /> Calculated on this device
        </span>
      </div>
      <section
        className="card insight-controls"
        aria-label="Insight date range"
      >
        <div className="insight-control-top">
          <div
            className="period-buttons"
            role="group"
            aria-label="Insight period"
          >
            {(
              [
                ['daily', 'Daily'],
                ['7', '7 days'],
                ['30', '30 days'],
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value}
                variant={period === value ? 'default' : 'ghost'}
                aria-pressed={period === value}
                onClick={() => {
                  try {
                    apply(periodRange(range.end, value), value);
                  } catch {
                    setError(
                      'This period would extend before 1900. Choose a later end date.',
                    );
                  }
                }}
              >
                {label}
              </Button>
            ))}
          </div>
          <Button
            variant="outline"
            onClick={() => {
              try {
                apply(weekRange(date, preferences.weekStart), '7');
              } catch {
                setError(
                  'The selected diary week extends outside supported dates.',
                );
              }
            }}
          >
            <CalendarDays size={16} aria-hidden="true" /> Diary week ·{' '}
            {preferences.weekStart === 'monday' ? 'Mon' : 'Sun'} start
          </Button>
        </div>
        <form onSubmit={submit} className="insight-range-form">
          <label className="field">
            <span>Range start</span>
            <input
              type="date"
              value={draft.start}
              min="1900-01-01"
              max="2100-12-31"
              required
              onChange={(event) =>
                setDraft({ ...draft, start: event.target.value })
              }
            />
          </label>
          <label className="field">
            <span>Range end</span>
            <input
              type="date"
              value={draft.end}
              min="1900-01-01"
              max="2100-12-31"
              required
              onChange={(event) =>
                setDraft({ ...draft, end: event.target.value })
              }
            />
          </label>
          <Button type="submit" variant="outline">
            Apply range
          </Button>
          <div className="range-navigation">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Previous insight period"
              disabled={!canShift(range, -1)}
              onClick={() => apply(shiftRange(range, -1), period)}
            >
              <ArrowLeft size={18} aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                apply(
                  periodRange(localDate(), period === 'custom' ? '7' : period),
                  period === 'custom' ? '7' : period,
                )
              }
            >
              Ending today
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Next insight period"
              disabled={!canShift(range, 1)}
              onClick={() => apply(shiftRange(range, 1), period)}
            >
              <ArrowRight size={18} aria-hidden="true" />
            </Button>
          </div>
        </form>
        {error && (
          <p className="error-notice" role="alert">
            {error}
          </p>
        )}
        <div className="insight-control-bottom">
          <label className="field">
            <span>Nutrient to explore</span>
            <select
              value={nutrient}
              onChange={(event) =>
                setSelected(event.target.value as NutrientId)
              }
            >
              {ids.map((id) => (
                <option key={id} value={id}>
                  {registry[id].label} ({registry[id].unit})
                </option>
              ))}
            </select>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={showPartial}
              onChange={(event) => setShowPartial(event.target.checked)}
            />
            <span>
              <strong>Show partial days</strong>
              <small>
                Shown separately; excluded from completed-day averages.
              </small>
            </span>
          </label>
          <Link className="text-link" to="/settings">
            Week start & target settings{' '}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </section>
      {!ready && (
        <div className="card route-loading" role="status">
          Reading your local diary…
        </div>
      )}
      {ready?.error && (
        <section className="card error-notice" role="alert">
          <p>{ready.error}</p>
          <Button
            variant="outline"
            onClick={() => setRetry((value) => value + 1)}
          >
            Retry insights
          </Button>
        </section>
      )}
      {days && summary && (
        <>
          <section
            className="insight-overview"
            aria-label="Completed-day summary"
            aria-live="polite"
          >
            <div className="card insight-stat">
              <span className="insight-stat-icon">
                <CheckCheck size={20} aria-hidden="true" />
              </span>
              <span className="eyebrow">DAYS INCLUDED</span>
              <strong data-testid="insight-denominator">
                {complete} of {days.length} complete
              </strong>
              <p>
                {partial} partial · {days.length - complete - partial} unlogged.
                Only days with entries and your completion mark count.
              </p>
            </div>
            <div className="card insight-stat">
              <span className="insight-stat-icon">
                <ChartNoAxesCombined size={20} aria-hidden="true" />
              </span>
              <span className="eyebrow">
                {registry[nutrient].label.toUpperCase()} · PER COMPLETED DAY
              </span>
              <strong data-testid="insight-average">
                {displayNutrient(nutrient, summary.average)}
              </strong>
              <p>
                {summary.average === null
                  ? 'Average unavailable: no completed days, or an included day has no known value.'
                  : `${summary.complete ? 'Recorded total' : 'Known subtotal'} average: ${displayNutrient(nutrient, summary.knownSum)} ÷ ${summary.n}. No calendar-day extrapolation.`}
              </p>
            </div>
            <div className="card insight-stat">
              <span className="insight-stat-icon">
                <Info size={20} aria-hidden="true" />
              </span>
              <span className="eyebrow">KNOWN NUTRIENT COVERAGE</span>
              <strong data-testid="insight-coverage">
                {percent(summary.coverage)}
              </strong>
              <p>
                {summary.fullDays} of {complete} included days have full{' '}
                {registry[nutrient].label.toLowerCase()} data.{' '}
                {summary.knownDays} have any known value.
              </p>
            </div>
          </section>
          {!days.some((day) => day.status !== 'unlogged') && (
            <section className="card insights-empty">
              <CalendarDays size={32} aria-hidden="true" />
              <h2>A little history starts with a day.</h2>
              <p>
                No intake was recorded in this range. Missing days represent
                missing records, never zero intake.
              </p>
              <Button asChild>
                <Link to="/diary" onClick={() => setDate(range.end)}>
                  Open diary for{' '}
                  {formatDate(range.end, { month: 'short', day: 'numeric' })}
                </Link>
              </Button>
            </section>
          )}
          <section className="card insight-trend">
            <div className="section-heading">
              <div>
                <span className="eyebrow">RECORDED, NEVER EXTRAPOLATED</span>
                <h2>{registry[nutrient].label} over time</h2>
                <p>
                  {formatDate(range.start)} – {formatDate(range.end)} ·{' '}
                  {days.length} calendar {days.length === 1 ? 'day' : 'days'}
                </p>
              </div>
              <a className="text-link" href="#daily-insight-data">
                Read data table ↓
              </a>
            </div>
            <InsightChart
              days={days}
              nutrient={nutrient}
              showPartial={showPartial}
              targetsEnabled={preferences.targetsEnabled}
            />
            <p className="field-hint">
              {showPartial
                ? 'Partial days show recorded amounts only.'
                : 'Partial days are hidden from this chart.'}{' '}
              Target marks use the target effective on each day; they do not
              establish nutritional adequacy.
            </p>
          </section>
          <section className="card insight-comparison">
            <h2>Compared with your selected targets</h2>
            {!preferences.targetsEnabled ? (
              <p>
                Target comparisons are turned off. You can keep exploring
                recorded amounts or enable comparisons in{' '}
                <Link className="text-link" to="/settings">
                  Settings
                </Link>
                .
              </p>
            ) : (
              <>
                <p>
                  Each completed day is compared with its own effective target.
                  A range average can hide differences between individual days.
                </p>
                <div className="classification-counts">
                  {(
                    [
                      'Below selected target',
                      'Within selected range',
                      'Above selected upper target',
                      'Insufficient information',
                    ] as const
                  ).map((label) => (
                    <div key={label}>
                      <strong>
                        {
                          summary.comparisons.filter(
                            (item) => item.label === label,
                          ).length
                        }
                      </strong>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
                {!complete ? (
                  <p>No logged, completed days to compare.</p>
                ) : !summary.complete ? (
                  <p>
                    Insufficient information for an average comparison: some
                    nutrient data is unknown. Known subtotals do not establish
                    intake adequacy.
                  </p>
                ) : !summary.allTargets ? (
                  <p>
                    No average target comparison: one or more included days had
                    no selected {registry[nutrient].label.toLowerCase()} target.
                  </p>
                ) : (
                  <div className="comparison-arithmetic">
                    {summary.lower !== null && (
                      <p>
                        Average selected lower bound:{' '}
                        {displayNutrient(nutrient, summary.lower)}. Recorded
                        average {displayNutrient(nutrient, summary.average)} −{' '}
                        {displayNutrient(nutrient, summary.lower)} ={' '}
                        {signed(nutrient, summary.lowerDifference!)}.
                      </p>
                    )}
                    {summary.upper !== null && (
                      <p>
                        Average selected upper bound:{' '}
                        {displayNutrient(nutrient, summary.upper)}. Recorded
                        average {displayNutrient(nutrient, summary.average)} −{' '}
                        {displayNutrient(nutrient, summary.upper)} ={' '}
                        {signed(nutrient, summary.upperDifference!)}.
                      </p>
                    )}
                    {summary.lower === null && summary.upper === null && (
                      <p>
                        Target types differ across these days; use the
                        individual comparisons below.
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
            <p className="field-hint">
              These are comparisons with selected targets, not deficiency
              diagnoses. Adult reference targets may be unsuitable for
              pregnancy, minors or clinical diets. No specialized
              recommendations are made.
            </p>
          </section>
          <section
            className="card insight-daily"
            id="daily-insight-data"
            tabIndex={-1}
          >
            <h2>Daily data</h2>
            <p>
              Every calendar day is listed.{' '}
              {showPartial
                ? 'Partial-day amounts are shown as recorded.'
                : 'Turn on “Show partial days” to reveal partial-day amounts.'}{' '}
              Only completed days enter the average.
            </p>
            <div
              className="insight-table-scroll"
              role="region"
              aria-label="Daily insight data"
              tabIndex={0}
            >
              <table className="insight-table">
                <caption>
                  {registry[nutrient].label} · {range.start} to {range.end} ·
                  amounts in {registry[nutrient].unit}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Diary day</th>
                    <th scope="col">Day status</th>
                    <th scope="col">Recorded amount</th>
                    <th scope="col">Known mass</th>
                    <th scope="col">Effective target</th>
                    <th scope="col">Comparison</th>
                  </tr>
                </thead>
                <tbody>
                  {days.map((day) => {
                    const goal = day.goal?.goals[nutrient] ?? null;
                    const classification = classifyIntake(
                      day.summary.known[nutrient],
                      day.summary.coverage[nutrient],
                      day.status === 'complete',
                      goal,
                      preferences.targetsEnabled,
                    );
                    const visible = day.status !== 'partial' || showPartial;
                    return (
                      <tr key={day.date}>
                        <th scope="row">
                          <Link to="/diary" onClick={() => setDate(day.date)}>
                            {formatDate(day.date, {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </Link>
                        </th>
                        <td>
                          <span
                            className={`day-status day-status-${day.status}`}
                          >
                            {day.status === 'complete'
                              ? '✓ Complete'
                              : day.status === 'partial'
                                ? 'Partial'
                                : 'Unlogged'}
                          </span>
                        </td>
                        <td>
                          {visible ? amount(day, nutrient) : 'Partial · hidden'}
                        </td>
                        <td>
                          {day.status === 'unlogged' || !visible
                            ? '—'
                            : `${percent(day.summary.coverage[nutrient])} of ${displayNutrient('1003', day.summary.mass)} logged mass`}
                        </td>
                        <td>
                          {!preferences.targetsEnabled ? (
                            'Comparisons off'
                          ) : goal ? (
                            <>
                              {goalCaption(goal, registry[nutrient].unit)}
                              <small>
                                Effective {day.goal!.effectiveFrom} · revision{' '}
                                {day.goal!.sequence} · {goal.source}
                              </small>
                            </>
                          ) : (
                            'No selected target'
                          )}
                        </td>
                        <td>
                          <strong>{classification.label}</strong>
                          <small>{classification.reason}</small>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <div className="insight-bottom-grid">
            <section className="card insight-macros">
              <h2>Macro distribution</h2>
              <p>
                Completed days only. All three macros must have full known
                coverage on every included day.
              </p>
              {!preferences.showCalories ? (
                <p>
                  Energy distribution is hidden with calories. You can enable
                  “Show calories” in Settings.
                </p>
              ) : !macros ? (
                <p>
                  Insufficient information: complete macro data and a positive
                  macro sum are needed.
                </p>
              ) : (
                <>
                  <div className="macro-strip" aria-hidden="true">
                    {macros.map((macro, index) => (
                      <span
                        key={macro.id}
                        className={`macro-segment macro-segment-${index}`}
                        style={{ width: `${macro.percent}%` }}
                      />
                    ))}
                  </div>
                  <table className="macro-table">
                    <caption>Approximate share of macro-derived energy</caption>
                    <thead>
                      <tr>
                        <th scope="col">Macro</th>
                        <th scope="col">Recorded sum</th>
                        <th scope="col">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {macros.map((macro) => (
                        <tr key={macro.id}>
                          <th scope="row">{registry[macro.id].label}</th>
                          <td>{displayNutrient(macro.id, macro.grams)}</td>
                          <td>{percent(macro.percent / 100)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="field-hint">
                    Approximate 4/4/9 calculation: protein × 4, carbohydrate ×
                    4, fat × 9, divided by their combined result. Not a
                    replacement for source energy; fiber, alcohol and other
                    factors can differ.
                  </p>
                </>
              )}
            </section>
            <section className="card insight-method">
              <span className="insight-stat-icon">
                <Info size={22} aria-hidden="true" />
              </span>
              <h2>What the gaps mean</h2>
              <p>
                Coverage is known nutrient mass ÷ all logged mass, a heuristic
                rather than clinical confidence. Recipe ingredient coverage is
                projected onto logged cooked weight; cooking retention remains
                approximate.
              </p>
              <p>
                A known zero counts as data. Unknown nutrients stay unknown. Any
                missing nutrient data suppresses that day’s target
                classification; averages never silently drop nutrient-unknown
                days.
              </p>
              <p>
                Edits reopen completed days for review. Mark them complete again
                in the diary when ready. This page never changes your records.
              </p>
            </section>
          </div>
          <section className="card insight-gaps">
            <h2>Nutrient coverage & data gaps</h2>
            <p>
              Denominator: {complete} logged, completed{' '}
              {complete === 1 ? 'day' : 'days'}. Known-subtotal averages are
              labelled; if any included day has no known value, its average is
              unavailable.
            </p>
            <div
              className="insight-table-scroll"
              role="region"
              aria-label="Nutrient coverage data"
              tabIndex={0}
            >
              <table className="insight-table">
                <caption>All visible nutrients across completed days</caption>
                <thead>
                  <tr>
                    <th scope="col">Nutrient</th>
                    <th scope="col">Average per completed day</th>
                    <th scope="col">Full-data days</th>
                    <th scope="col">Known mass coverage</th>
                  </tr>
                </thead>
                <tbody>
                  {ids.map((id) => {
                    const item = summarizeInsightNutrient(
                      days,
                      id,
                      preferences.targetsEnabled,
                    );
                    return (
                      <tr key={id}>
                        <th scope="row">{registry[id].label}</th>
                        <td>
                          {displayNutrient(id, item.average)}
                          {item.average !== null && !item.complete
                            ? ' known subtotal'
                            : ''}
                        </td>
                        <td>
                          {item.fullDays} / {complete}
                        </td>
                        <td>{percent(item.coverage)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
