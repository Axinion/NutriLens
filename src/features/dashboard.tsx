import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Coffee,
  ChevronDown,
  Cookie,
  Flame,
  Leaf,
  Moon,
  Salad,
  ShieldCheck,
  Sparkles,
  Sprout,
  Sun,
  Wheat,
} from 'lucide-react';
import { usePreferences } from '@/app/preferences-context';
import { useDiary } from '@/app/diary-context';
import { AddFoodButton } from '@/components/add-food';
import { BotanicalArt } from '@/components/brand';
import { DateSelector } from '@/components/date-selector';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { db } from '@/data/database';
import { nutrientIds, registry } from '@/data/models';
import type { NutrientId } from '@/data/models';
import {
  diaryEntrySchema,
  goalProfileSchema,
  meals,
} from '@/data/diary-models';
import type { DiaryEntry, GoalProfile, Meal } from '@/data/diary-models';
import { diaryRepository } from '@/data/diary-repository';
import { toggleFavorite } from '@/data/food-repository';
import { formatDate, isLocalDate, localDate } from '@/domain/dates';
import {
  applicableGoals,
  goalCaption,
  goalProgress,
  summarizeEntries,
} from '@/domain/diary';
import { displayNutrient } from '@/domain/nutrients';
import { DiaryEntryForm } from './diary-entry-form';
import { RecipeLogButton, RecipeLogForm } from './recipe-log';
import { SaveTemplateButton } from './save-template-button';

const mealInfo = [
  {
    name: 'Breakfast',
    key: 'breakfast',
    hint: 'A gentle start',
    icon: Coffee,
    tone: 'amber',
  },
  {
    name: 'Lunch',
    key: 'lunch',
    hint: 'A midday pause',
    icon: Sun,
    tone: 'green',
  },
  {
    name: 'Dinner',
    key: 'dinner',
    hint: 'Time to wind down',
    icon: Moon,
    tone: 'purple',
  },
  {
    name: 'Snacks',
    key: 'snacks',
    hint: 'The little in-betweens',
    icon: Cookie,
    tone: 'rose',
  },
] as const;
type DayView = {
  date: string;
  entries: DiaryEntry[];
  status: 'unlogged' | 'partial' | 'complete';
  goal: GoalProfile | null;
  error: string | null;
};
function useDay(date: string) {
  const result = useLiveQuery(async (): Promise<DayView> => {
    try {
      return await db.transaction(
        'r',
        db.diaryEntries,
        db.dayStatuses,
        db.goalProfiles,
        async () => {
          const entries = (
            await db.diaryEntries
              .where('localDate')
              .equals(date)
              .sortBy('createdAt')
          ).map((entry) => diaryEntrySchema.parse(entry));
          const status = await db.dayStatuses.get(date);
          const profiles = (await db.goalProfiles.toArray()).map((profile) =>
            goalProfileSchema.parse(profile),
          );
          return {
            date,
            entries,
            status: entries.length
              ? status?.status === 'complete'
                ? 'complete'
                : 'partial'
              : 'unlogged',
            goal: applicableGoals(profiles, date),
            error: null,
          };
        },
      );
    } catch {
      return {
        date,
        entries: [],
        status: 'unlogged',
        goal: null,
        error:
          'The diary could not be read. Your stored records have been preserved. Reload to retry.',
      };
    }
  }, [date]);
  return result?.date === date ? result : undefined;
}
function amountLabel(entries: DiaryEntry[], id: NutrientId) {
  const summary = summarizeEntries(entries);
  if (!entries.length) return 'Not logged';
  const amount = displayNutrient(id, summary.known[id]);
  return (
    amount +
    (summary.known[id] !== null && summary.coverage[id] < 0.999999
      ? ' known subtotal'
      : '')
  );
}
function CopyEntriesButton({
  entries,
  label,
  meal,
}: {
  entries: DiaryEntry[];
  label: string;
  meal?: Meal;
}) {
  const { run, busy, setDate } = useDiary();
  const [open, setOpen] = useState(false),
    [captured, setCaptured] = useState<DiaryEntry[]>([]),
    [destination, setDestination] = useState(''),
    [destinationMeal, setMeal] = useState<Meal | 'preserve'>(
      meal ?? 'preserve',
    );
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (
      await run(() =>
        diaryRepository.copy(captured, {
          localDate: destination,
          ...(destinationMeal === 'preserve' ? {} : { meal: destinationMeal }),
        }),
      )
    ) {
      setOpen(false);
      setDate(destination);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (value) {
          setCaptured(structuredClone(entries));
          setDestination('');
          setMeal(meal ?? 'preserve');
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="small" disabled={!entries.length}>
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{label}</DialogTitle>
        <DialogDescription>
          Copy {captured.length} saved{' '}
          {captured.length === 1 ? 'entry' : 'entries'} to an explicit
          destination. This adds entries without replacing existing food.
          Copying to the same meal/day creates duplicates.
        </DialogDescription>
        <ul className="copy-preview">
          {captured.map((entry) => (
            <li key={entry.id}>
              {entry.displayNameSnapshot} · {entry.grams} g · {entry.meal}
            </li>
          ))}
        </ul>
        <form className="stack" onSubmit={submit}>
          <label className="field">
            <span>Destination date</span>
            <input
              aria-label="Destination date"
              type="date"
              required
              min="1900-01-01"
              max="2100-12-31"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Destination meal</span>
            <select
              aria-label="Destination meal"
              value={destinationMeal}
              onChange={(e) => setMeal(e.target.value as Meal | 'preserve')}
            >
              <option value="preserve">Keep each original meal</option>
              {meals.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <p className="field-hint">
            {isLocalDate(destination)
              ? `Will append ${captured.length} entries on ${formatDate(destination)} · ${destinationMeal === 'preserve' ? 'original meal groups' : destinationMeal}. That day will reopen as partial.`
              : 'Choose a date before confirming.'}
          </p>
          <Button type="submit" disabled={busy || !isLocalDate(destination)}>
            Confirm copy
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
function MealSections({ entries }: { entries: DiaryEntry[] }) {
  const { run, busy, report } = useDiary(),
    { preferences } = usePreferences();
  const [editing, setEditing] = useState<DiaryEntry | null>(null),
    [deleting, setDeleting] = useState<DiaryEntry | null>(null);
  const entryTrigger = useRef<HTMLButtonElement | null>(null);
  function restoreEntryFocus(event: Event) {
    event.preventDefault();
    if (entryTrigger.current?.isConnected) entryTrigger.current.focus();
    else
      document.getElementById('main-content')?.focus({ preventScroll: true });
  }
  const usage = useLiveQuery(() => db.foodUsage.toArray(), [], []);
  return (
    <>
      <div className="meal-list">
        {mealInfo.map(({ key, name, hint, icon: Icon, tone }) => {
          const list = entries.filter((entry) => entry.meal === key);
          return (
            <section
              className="diary-meal"
              key={key}
              aria-label={name}
              data-meal={key}
            >
              <div className="meal-row">
                <details open={list.length > 0 ? true : undefined}>
                  <summary>
                    <span className={`meal-icon ${tone}`}>
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <span className="meal-name">
                      <strong>{name}</strong>
                      <small>{hint}</small>
                    </span>
                    <span className="meal-status">
                      {list.length
                        ? `${list.length} ${list.length === 1 ? 'food' : 'foods'}`
                        : 'Not logged'}
                    </span>
                    <ChevronDown
                      className="disclosure-icon"
                      size={16}
                      aria-hidden="true"
                    />
                  </summary>
                  {!list.length ? (
                    <div className="meal-empty">
                      <p>No foods recorded for this meal.</p>
                      <p>An empty meal does not mean zero intake.</p>
                    </div>
                  ) : (
                    <div className="meal-content">
                      <p className="meal-totals">
                        Protein {amountLabel(list, '1003')} · Carbs{' '}
                        {amountLabel(list, '1005')} · Fat{' '}
                        {amountLabel(list, '1004')} · Fiber{' '}
                        {amountLabel(list, '1079')}
                        {preferences.showCalories
                          ? ` · Energy ${amountLabel(list, '1008')}`
                          : ''}
                      </p>
                      <ul
                        className="diary-entries"
                        aria-label={`${name} entries`}
                      >
                        {list.map((entry) => (
                          <li
                            className="diary-entry"
                            key={entry.id}
                            data-entry-id={entry.id}
                          >
                            <div className="entry-heading">
                              <strong>{entry.displayNameSnapshot}</strong>
                              <span>
                                {new Intl.NumberFormat('en-US', {
                                  maximumFractionDigits: 2,
                                }).format(entry.grams)}{' '}
                                g
                                {entry.portionSnapshot
                                  ? ` · ${entry.portionSnapshot.quantity} × ${entry.portionSnapshot.label}`
                                  : ''}
                              </span>
                            </div>
                            <p className="field-hint">
                              Protein{' '}
                              {displayNutrient(
                                '1003',
                                (entry.schemaVersion === 2
                                  ? entry.knownSubtotalSnapshot
                                  : entry.nutrientSnapshot)['1003'],
                              )}{' '}
                              · Fiber{' '}
                              {displayNutrient(
                                '1079',
                                (entry.schemaVersion === 2
                                  ? entry.knownSubtotalSnapshot
                                  : entry.nutrientSnapshot)['1079'],
                              )}
                              {preferences.showCalories
                                ? ` · ${displayNutrient('1008', (entry.schemaVersion === 2 ? entry.knownSubtotalSnapshot : entry.nutrientSnapshot)['1008'])}`
                                : ''}
                            </p>
                            {entry.schemaVersion === 2 && (
                              <p className="field-hint">
                                Recipe revision {entry.recipeSnapshot.number}.{' '}
                                {Object.values(entry.coverageSnapshot).some(
                                  (value) => value < 0.999999,
                                )
                                  ? 'Some amounts are known subtotals; ingredients have missing nutrient data.'
                                  : 'Calculated from saved ingredients and measured yield.'}
                              </p>
                            )}
                            <div className="entry-actions">
                              <Button
                                variant="ghost"
                                size="small"
                                onClick={(event) => {
                                  entryTrigger.current = event.currentTarget;
                                  setEditing(entry);
                                }}
                              >
                                Edit entry
                              </Button>
                              <Button
                                variant="ghost"
                                size="small"
                                onClick={(event) => {
                                  entryTrigger.current = event.currentTarget;
                                  setDeleting(entry);
                                }}
                              >
                                Delete entry
                              </Button>
                              {entry.schemaVersion === 1 ? (
                                <AddFoodButton
                                  food={entry.foodSnapshot}
                                  initialGrams={entry.grams}
                                  meal={entry.meal}
                                  label="Log again"
                                />
                              ) : (
                                <RecipeLogButton
                                  recipe={entry.recipeSnapshot}
                                  initialGrams={entry.grams}
                                  meal={entry.meal}
                                  label="Log again"
                                />
                              )}
                              {entry.schemaVersion === 1 && (
                                <Button
                                  variant="ghost"
                                  size="small"
                                  aria-pressed={
                                    usage.find(
                                      (item) => item.foodId === entry.foodId,
                                    )?.favorite ?? false
                                  }
                                  onClick={async () => {
                                    try {
                                      await toggleFavorite(entry.foodId);
                                    } catch {
                                      report(
                                        'Favorite could not be saved.',
                                        true,
                                      );
                                    }
                                  }}
                                >
                                  {usage.find(
                                    (item) => item.foodId === entry.foodId,
                                  )?.favorite
                                    ? 'Unfavorite'
                                    : 'Favorite'}
                                </Button>
                              )}
                            </div>
                            <details className="entry-source">
                              <summary>Saved entry source</summary>
                              <p className="field-hint">
                                {entry.foodId} · release {entry.sourceVersion} ·{' '}
                                {entry.schemaVersion === 1
                                  ? entry.foodSnapshot.provenance.publisher
                                  : `Recipe revision ${entry.recipeSnapshot.number} · ${entry.recipeSnapshot.ingredients.length} saved ingredients`}
                              </p>
                              <p className="field-hint">
                                Recorded {entry.createdAt} · original timezone{' '}
                                {entry.originalTimezone}. Local day{' '}
                                {entry.localDate} is preserved across travel.
                                Food and nutrient snapshots do not change when
                                the catalog changes.
                              </p>
                            </details>
                          </li>
                        ))}
                      </ul>
                      <CopyEntriesButton
                        entries={list}
                        meal={key}
                        label={`Copy ${name.toLowerCase()}`}
                      />
                      <SaveTemplateButton
                        entries={list}
                        label={`Save ${name.toLowerCase()} as template`}
                      />
                    </div>
                  )}
                </details>
                <AddFoodButton meal={name} compact />
              </div>
            </section>
          );
        })}
      </div>
      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent
          className="diary-log-dialog"
          onCloseAutoFocus={restoreEntryFocus}
        >
          <DialogTitle>Edit diary entry</DialogTitle>
          <DialogDescription>
            {editing?.displayNameSnapshot}. Quantities use the original saved
            food data.
          </DialogDescription>
          {editing &&
            (editing.schemaVersion === 1 ? (
              <DiaryEntryForm
                key={editing.revision}
                entry={editing}
                food={editing.foodSnapshot}
                onSaved={() => setEditing(null)}
              />
            ) : (
              <RecipeLogForm
                key={editing.revision}
                entry={editing}
                recipe={editing.recipeSnapshot}
                onSaved={() => setEditing(null)}
              />
            ))}
        </DialogContent>
      </Dialog>
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      >
        <DialogContent onCloseAutoFocus={restoreEntryFocus}>
          <DialogTitle>Delete this diary entry?</DialogTitle>
          <DialogDescription>
            {deleting?.displayNameSnapshot} · {deleting?.grams} g. This removes
            only this entry, reopens the day, and can be undone using the diary
            notice.
          </DialogDescription>
          <div className="dialog-actions">
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Keep entry
            </Button>
            <Button
              disabled={busy}
              onClick={async () => {
                if (
                  deleting &&
                  (await run(() => diaryRepository.remove(deleting)))
                )
                  setDeleting(null);
              }}
            >
              Confirm delete entry
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
function DailyNutrition({ view }: { view: DayView }) {
  const { preferences } = usePreferences(),
    summary = summarizeEntries(view.entries);
  const enabled = preferences.targetsEnabled,
    complete = view.status === 'complete';
  const main = [
    { id: '1003', name: 'Protein', icon: Salad, tone: 'green' },
    { id: '1005', name: 'Carbs', icon: Wheat, tone: 'amber' },
    { id: '1004', name: 'Fat', icon: Sun, tone: 'purple' },
    { id: '1079', name: 'Fiber', icon: Leaf, tone: 'rose' },
  ] as const;
  function target(id: NutrientId) {
    const goal = enabled ? view.goal?.goals[id] : null;
    if (!goal)
      return (
        <p className="field-hint">
          {enabled ? 'No selected target' : 'Target comparisons off'}
        </p>
      );
    const progress = goalProgress(
      goal,
      summary.known[id],
      summary.coverage[id],
      complete,
    );
    return (
      <div className="goal-progress">
        <p className="field-hint">{goalCaption(goal, registry[id].unit)}</p>
        {progress.percent !== null && (
          <progress
            max={100}
            value={progress.percent}
            aria-label={`${registry[id].label}: ${goal.kind === 'maximum' ? 'recorded amount relative to limit' : 'recorded amount relative to selected target'}`}
          />
        )}
        <p className="field-hint">{progress.label}</p>
      </div>
    );
  }
  return (
    <>
      {preferences.showCalories && (
        <section className="card energy-card">
          <span className="meal-icon amber">
            <Flame size={21} aria-hidden="true" />
          </span>
          <div>
            <h3>Calories</h3>
            <p>
              <strong>
                {summary.count
                  ? displayNutrient('1008', summary.known['1008'])
                  : '—'}
              </strong>
              {summary.count && summary.coverage['1008'] < 1
                ? ' · Known subtotal; incomplete data'
                : summary.count
                  ? ' · Recorded intake'
                  : ' · No intake recorded'}
            </p>
            {target('1008')}
          </div>
        </section>
      )}
      <div className="nutrient-grid">
        {main.map(({ id, name, icon: Icon, tone }) => (
          <section
            className={`card nutrient-card ${tone}`}
            key={id}
            data-testid={`daily-${name.toLowerCase()}`}
          >
            <div className="nutrient-top">
              <span>{name}</span>
              <Icon size={17} aria-hidden="true" />
            </div>
            <div className="nutrient-value">
              <span
                {...(!summary.count
                  ? { 'aria-label': 'No recorded intake' }
                  : {})}
              >
                {summary.count
                  ? summary.known[id] === null
                    ? '—'
                    : new Intl.NumberFormat('en-US', {
                        maximumFractionDigits: 2,
                      }).format(summary.known[id])
                  : '—'}
              </span>
              <small>{registry[id].unit}</small>
            </div>
            <div className="nutrient-caption">
              {!summary.count
                ? 'No intake recorded'
                : summary.known[id] === null
                  ? 'Unavailable for recorded foods'
                  : summary.coverage[id] < 0.999999
                    ? 'Known subtotal · incomplete data'
                    : 'Recorded total'}
            </div>
            {summary.count > 0 && (
              <p className="field-hint">
                {Math.round(summary.coverage[id] * 100)}% of logged mass has
                data
              </p>
            )}
            {target(id)}
          </section>
        ))}
      </div>
      <p className="overview-note">
        {summary.count
          ? `${summary.count} recorded ${summary.count === 1 ? 'entry' : 'entries'} · ${complete ? 'Marked complete by you' : 'Partial day; more food may be unlogged'}. Coverage uses known logged mass; recipe portions use their saved input-ingredient coverage. This is a data heuristic, not clinical confidence.`
          : 'A blank page, not zero intake. Add your first food when you are ready.'}
      </p>
      {enabled && (
        <p className="field-hint">
          {view.goal
            ? `Targets effective ${formatDate(view.goal.effectiveFrom)} · revision ${view.goal.sequence}. Past days use their applicable target history.`
            : 'No target profile applies to this date. Targets are never backfilled automatically.'}{' '}
          <Link to="/settings" className="text-link">
            Edit targets and display
          </Link>
        </p>
      )}
      <details className="card daily-nutrients">
        <summary>All recorded nutrients & coverage</summary>
        <p className="field-hint">
          Totals describe recorded foods only. A known subtotal omits unknown
          contributions; it is not the full intake. Upper limits are ceilings,
          not goals. This does not diagnose nutrient deficiency.
        </p>
        <div
          className="nutrient-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Daily nutrient details, scroll for all columns"
        >
          <table className="nutrient-table">
            <caption>Selected day nutrition</caption>
            <thead>
              <tr>
                <th scope="col">Nutrient</th>
                <th scope="col">Recorded amount</th>
                <th scope="col">Known mass</th>
                <th scope="col">Selected target</th>
              </tr>
            </thead>
            <tbody>
              {nutrientIds
                .filter((id) => preferences.showCalories || id !== '1008')
                .map((id) => (
                  <tr key={id}>
                    <th scope="row">{registry[id].label}</th>
                    <td>
                      {!summary.count
                        ? 'Not logged'
                        : displayNutrient(id, summary.known[id])}
                      {summary.known[id] !== null &&
                      summary.coverage[id] < 0.999999
                        ? ' (known subtotal)'
                        : ''}
                    </td>
                    <td>
                      {summary.count
                        ? `${Math.round(summary.coverage[id] * 100)}%`
                        : '—'}
                    </td>
                    <td>
                      {enabled && view.goal?.goals[id] ? (
                        <>
                          {target(id)}
                          <span className="field-hint">
                            {view.goal.goals[id]!.source}
                            {view.goal.goals[id]!.referenceVersion
                              ? ` · ${view.goal.goals[id]!.referenceVersion}`
                              : ''}
                          </span>
                        </>
                      ) : (
                        'Unset / off'
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
function RecentFoods() {
  const records = useLiveQuery(
    async () =>
      (
        await db.diaryEntries
          .orderBy('createdAt')
          .reverse()
          .limit(100)
          .toArray()
      ).map((entry) => diaryEntrySchema.parse(entry)),
    [],
    [],
  );
  const seen = new Set<string>(),
    recent = records
      .filter((entry) => {
        if (seen.has(entry.foodId)) return false;
        seen.add(entry.foodId);
        return true;
      })
      .slice(0, 6);
  return (
    <section className="card recents-card">
      <div className="card-heading">
        <div>
          <h2>Recently logged</h2>
          <p>Quick re-log using your saved food or recipe snapshot.</p>
        </div>
        <Coffee size={18} aria-hidden="true" />
      </div>
      {!recent.length ? (
        <div className="inline-empty">
          <span className="empty-outline">
            <Salad size={24} aria-hidden="true" />
          </span>
          <div>
            <h3>A little familiarity, soon.</h3>
            <p>Foods you log will find a home here for an easy return.</p>
          </div>
        </div>
      ) : (
        <ul className="recent-entries">
          {recent.map((entry) => (
            <li key={entry.foodId}>
              <div>
                <strong>{entry.displayNameSnapshot}</strong>
                <p className="field-hint">
                  Last portion {entry.grams} g · {formatDate(entry.localDate)}
                </p>
              </div>
              {entry.schemaVersion === 1 ? (
                <AddFoodButton
                  food={entry.foodSnapshot}
                  initialGrams={entry.grams}
                  label="Log again"
                />
              ) : (
                <RecipeLogButton
                  recipe={entry.recipeSnapshot}
                  initialGrams={entry.grams}
                  label="Log again"
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
function DayContent({
  date,
  setDate,
  diary = false,
}: {
  date: string;
  setDate: (date: string) => void;
  diary?: boolean;
}) {
  const view = useDay(date),
    { report } = useDiary();
  const [completing, setCompleting] = useState(false);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {diary ? 'ONE MEAL AT A TIME' : 'A LITTLE AWARENESS, EVERY DAY'}
          </span>
          <h1>
            {diary ? 'Diary' : date === localDate() ? 'Today.' : 'Your day.'}
          </h1>
          <p>
            {formatDate(date, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </p>
        </div>
        <DateSelector date={date} onChange={setDate} />
      </div>
      {!diary && (
        <section className="day-hero">
          <div className="hero-copy">
            <span className="hero-label">
              <Sprout size={16} aria-hidden="true" /> GOOD FOOD. A LITTLE
              PERSPECTIVE.
            </span>
            <h2>
              Nourishment,
              <br />
              without the noise.
            </h2>
            <p>
              A space to notice what you eat, understand your nutrition, and
              find your own balance.
            </p>
            <div className="hero-actions">
              <AddFoodButton />
              <span className="hero-footnote">One meal at a time.</span>
            </div>
          </div>
          <BotanicalArt />
        </section>
      )}
      {view === undefined ? (
        <p role="status" className="route-loading">
          Reading your diary…
        </p>
      ) : view.error ? (
        <div className="error-notice" role="alert">
          <p>{view.error}</p>
          <Button variant="outline" onClick={() => window.location.reload()}>
            Reload diary
          </Button>
        </div>
      ) : (
        <>
          <div className="section-heading day-status-heading">
            <div>
              <h2>{diary ? 'Your recorded day' : 'Your daily overview'}</h2>
              <p className="field-hint">Selected day: {formatDate(date)}</p>
            </div>
            <span className="status-tag">
              <span className="status-dot" />
              {view.status === 'complete'
                ? 'Complete day'
                : view.status === 'partial'
                  ? 'Partial day'
                  : 'Unlogged day'}
            </span>
          </div>
          <div className="day-controls">
            <Button
              variant="outline"
              disabled={!view.entries.length || completing}
              onClick={async () => {
                setCompleting(true);
                try {
                  await diaryRepository.complete(
                    date,
                    view.status !== 'complete',
                  );
                  report(
                    view.status === 'complete'
                      ? 'Day reopened as partial.'
                      : 'Day marked complete. Future edits will reopen it.',
                  );
                } catch (failure) {
                  report(
                    failure instanceof Error
                      ? failure.message
                      : 'Day status could not be saved.',
                    true,
                  );
                } finally {
                  setCompleting(false);
                }
              }}
            >
              {view.status === 'complete' ? 'Reopen day' : 'Mark day complete'}
            </Button>
            <CopyEntriesButton entries={view.entries} label="Copy day" />
            <SaveTemplateButton
              entries={view.entries}
              label="Save day as template"
            />
            <Button asChild variant="ghost">
              <Link to="/settings">Targets & display</Link>
            </Button>
          </div>
          <DailyNutrition view={view} />
          <div className="dashboard-columns">
            <div className="stack">
              <section className="card meals-card">
                <div className="card-heading">
                  <div>
                    <h2>Your meals</h2>
                    <p>
                      Amounts are saved with their original nutrition source.
                    </p>
                  </div>
                  {diary ? (
                    <AddFoodButton />
                  ) : (
                    <Button asChild variant="ghost" size="small">
                      <Link to="/diary">
                        Open diary <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    </Button>
                  )}
                </div>
                <MealSections entries={view.entries} />
              </section>
              <RecentFoods />
            </div>
            <aside className="stack">
              <section className="card info-card">
                <span className="feature-icon">
                  <ShieldCheck size={21} aria-hidden="true" />
                </span>
                <h2>Your record stays yours.</h2>
                <p>
                  Food data, entries and targets stay in this browser. Browser
                  clearing or eviction can remove them. Keep original labels;
                  save a JSON backup in Settings → Backup & recovery.
                </p>
                <Link className="text-link" to="/search">
                  Explore local foods{' '}
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </section>
              <section className="insight-card">
                <span className="insight-kicker">
                  <Sparkles size={16} aria-hidden="true" /> A LITTLE PERSPECTIVE
                </span>
                <h2>
                  Patterns take time.
                  <br />
                  And that’s okay.
                </h2>
                <p>
                  Your insights use completed diary days, with clear context and
                  no guesswork.
                </p>
                <Link className="text-link" to="/insights">
                  Explore nutrition insights{' '}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </section>
            </aside>
          </div>
        </>
      )}
      <footer className="content-footer">
        <ShieldCheck size={14} aria-hidden="true" />
        <span>On this device. At your pace.</span>
        <span className="footer-divider">·</span>
        <span>Built for awareness, not perfection.</span>
      </footer>
    </>
  );
}
export function TodayPage(props: {
  date: string;
  setDate: (date: string) => void;
}) {
  return <DayContent {...props} />;
}
export function DiaryPage(props: {
  date: string;
  setDate: (date: string) => void;
}) {
  return <DayContent {...props} diary />;
}
