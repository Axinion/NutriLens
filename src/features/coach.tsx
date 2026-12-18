import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Leaf,
  SlidersHorizontal,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useDiary } from '@/app/diary-context';
import { Button } from '@/components/ui/button';
import { DateSelector } from '@/components/date-selector';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  applyRecommendation,
  readCoachState,
  recommendationStamp,
  restoreDismissed,
  saveFeedback,
  type CoachState,
} from '@/data/coach-repository';
import type { CoachSettings } from '@/data/coach-models';
import { db } from '@/data/database';
import type { Food, NutrientId } from '@/data/models';
import { registry } from '@/data/models';
import { meals, type Meal } from '@/data/entry-values';
import {
  effectiveDiet,
  rankRecommendations,
  recurringPatterns,
  type Recommendation,
  type RankingSelection,
} from '@/domain/recommendations';
import { formatDate } from '@/domain/dates';
import { displayNutrient } from '@/domain/nutrients';
import { CoachFilters } from './coach-filters';
import { DiaryFoodPicker } from './diary-food-picker';
import { FoodReviewEditor } from './food-review';
import { RecommendationCard, RecommendationFacts } from './recommendation-card';
import { GrokExplanation } from './grok-explanation';

type Modal =
  | {
      kind: 'filters';
      settings: CoachSettings;
      notes: string;
      ids: NutrientId[];
    }
  | { kind: 'pick-review' | 'pick-compare' }
  | { kind: 'review'; food: Food }
  | {
      kind: 'confirm';
      item: Recommendation;
      selection: RankingSelection;
      stamp: string;
      state: CoachState;
    }
  | null;
export function CoachPage() {
  const { date, setDate, run, busy } = useDiary();
  const [params, setParams] = useSearchParams();
  const [mode, setMode] = useState<RankingSelection['mode']>(
    params.has('compare') ? 'compare' : 'addition',
  );
  const [foodId, setFoodId] = useState(params.get('compare') ?? ''),
    [entryId, setEntryId] = useState(''),
    [anchor, setAnchor] = useState(params.get('anchor') ?? ''),
    [grams, setGrams] = useState(params.get('grams') ?? '100');
  const [chosen, setChosen] = useState<NutrientId[] | null>(null),
    [modal, setModal] = useState<Modal>(null),
    [notice, setNotice] = useState(''),
    [error, setError] = useState(''),
    [retry, setRetry] = useState(0);
  const trigger = useRef<HTMLElement | null>(null);
  const result = useLiveQuery(async () => {
    try {
      return { date, state: await readCoachState(date), error: '' };
    } catch {
      return {
        date,
        state: null,
        error:
          'The coach could not read local records. Existing records are preserved. Retry after checking your data.',
      };
    }
  }, [date, retry]);
  const ready = result?.date === date ? result : undefined,
    state = ready?.state;
  const context = state?.context;
  const goalIds = useMemo<NutrientId[]>(
    () =>
      (Object.keys(context?.goal?.goals ?? {}) as NutrientId[]).filter(
        (id) => id !== '1008',
      ),
    [context?.goal],
  );
  const objectives =
    chosen === null ? goalIds : chosen.filter((id) => goalIds.includes(id));
  const entries =
    context?.entries.filter((entry) => entry.schemaVersion === 1) ?? [];
  const selectedEntry =
    entries.find((entry) => entry.id === entryId) ?? entries[0];
  const compareFood = context?.foods.find((food) => food.id === foodId);
  const source =
    mode === 'swap'
      ? selectedEntry?.schemaVersion === 1
        ? selectedEntry.foodSnapshot
        : undefined
      : mode === 'compare'
        ? compareFood
        : undefined;
  const portions =
    source?.portions.filter(
      (portion) =>
        portion.grams !== null && portion.grams >= 0.1 && portion.grams <= 500,
    ) ?? [];
  const anchorId =
    portions.find((portion) => portion.id === anchor)?.id ??
    portions.find(
      (portion) => portion.id === selectedEntry?.portionSnapshot?.id,
    )?.id ??
    portions[0]?.id ??
    '';
  const selection: RankingSelection = {
    mode,
    entryId: selectedEntry?.id ?? '',
    foodId,
    grams: Number(grams),
    anchorId,
    objectives,
  };
  const ranking = useMemo(
    () =>
      context
        ? rankRecommendations(context, {
            mode,
            entryId: selectedEntry?.id ?? '',
            foodId,
            grams: Number(grams),
            anchorId,
            objectives:
              chosen === null
                ? goalIds
                : chosen.filter((id) => goalIds.includes(id)),
          })
        : null,
    [
      context,
      mode,
      selectedEntry?.id,
      foodId,
      grams,
      anchorId,
      chosen,
      goalIds,
    ],
  );
  const patterns = state ? recurringPatterns(state.days, objectives) : [];
  function open(next: Modal) {
    trigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setError('');
    setModal(next);
  }
  function close() {
    setModal(null);
    if (params.has('review')) {
      const next = new URLSearchParams(params);
      next.delete('review');
      setParams(next, { replace: true });
    }
  }
  const requestedReview = params.get('review');
  const queryReview = context?.foods.find(
    (food) => food.id === requestedReview,
  );
  const activeModal =
    modal ??
    (queryReview ? { kind: 'review' as const, food: queryReview } : null);
  const dismissed =
    context?.feedback.filter(
      (item) =>
        item.localDate === date &&
        item.mode === mode &&
        item.value === 'dismissed',
    ).length ?? 0;
  async function feedback(
    item: Recommendation,
    value: 'helpful' | 'dismissed',
  ) {
    try {
      const existing = context?.feedback.find(
        (feedback) =>
          feedback.localDate === date &&
          feedback.mode === mode &&
          feedback.foodId === item.food.id,
      );
      if (value === 'helpful' && existing?.value === 'helpful')
        await db.write(db.recommendationFeedback, () =>
          db.recommendationFeedback.delete(existing.id),
        );
      else await saveFeedback(date, mode, item.food.id, value);
      setNotice(
        value === 'dismissed'
          ? 'Suggestion dismissed for this day. You can restore it below.'
          : 'Feedback updated locally. No model is trained or contacted.',
      );
      setError('');
    } catch {
      setError('Feedback could not be saved. Previous records are preserved.');
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">THOUGHTFUL, TRANSPARENT GUIDANCE</span>
          <h1>Coach</h1>
          <p>Practical food comparisons. Every number has a source.</p>
        </div>
        <DateSelector date={date} onChange={setDate} />
      </div>
      {!ready && (
        <div className="card route-loading" role="status">
          Reading local foods and diary history…
        </div>
      )}
      {ready?.error && (
        <section className="card error-notice" role="alert">
          <p>{ready.error}</p>
          <Button
            variant="outline"
            onClick={() => setRetry((value) => value + 1)}
          >
            Retry coach
          </Button>
        </section>
      )}
      {context && state && ranking && (
        <>
          <section className="card coach-hero">
            <span className="coach-emblem">
              <Sparkles size={28} aria-hidden="true" />
            </span>
            <div>
              <span className="eyebrow">COMPUTED HERE. EXPLAINED CLEARLY.</span>
              <h2>A few possibilities, on your terms.</h2>
              <p>
                Planning comparisons use {formatDate(date)} and its selected
                targets. Nothing is logged automatically. There is no need to
                make up an incomplete or higher-calorie day.
              </p>
              <div className="coach-badges">
                <span className="status-tag">
                  <ShieldCheck size={14} aria-hidden="true" /> Offline
                  deterministic engine
                </span>
                <span className="status-tag">
                  {context.complete
                    ? '✓ Completed day'
                    : context.entries.length
                      ? 'Partial day · review needed'
                      : 'Unlogged day'}
                </span>
                <span className="status-tag">
                  Diet: {effectiveDiet(context.diet, context.settings.diet)}
                </span>
              </div>
            </div>
          </section>
          <section
            className="card coach-controls"
            aria-label="Recommendation controls"
          >
            <div className="coach-control-row">
              <div
                className="period-buttons"
                role="group"
                aria-label="Recommendation type"
              >
                {(['addition', 'swap', 'compare'] as const).map((value) => (
                  <Button
                    key={value}
                    variant={mode === value ? 'default' : 'ghost'}
                    aria-pressed={mode === value}
                    onClick={() => {
                      setMode(value);
                      if (value !== 'compare') {
                        const next = new URLSearchParams(params);
                        next.delete('compare');
                        next.delete('grams');
                        next.delete('anchor');
                        setParams(next, { replace: true });
                      }
                    }}
                  >
                    {value === 'addition'
                      ? 'Additions'
                      : value === 'swap'
                        ? 'Diary swaps'
                        : 'Food comparison'}
                  </Button>
                ))}
              </div>
              <div className="coach-control-actions">
                <Button
                  variant="outline"
                  onClick={() =>
                    open({
                      kind: 'filters',
                      settings: structuredClone(context.settings),
                      notes: context.exclusionNotes,
                      ids: goalIds,
                    })
                  }
                >
                  <SlidersHorizontal size={16} aria-hidden="true" /> Coach
                  filters
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => open({ kind: 'pick-review' })}
                >
                  Review food evidence
                </Button>
              </div>
            </div>
            <fieldset className="coach-objectives">
              <legend>Selected goals for this comparison</legend>
              {goalIds.length ? (
                goalIds.map((id) => (
                  <label className="check-row" key={id}>
                    <input
                      type="checkbox"
                      checked={objectives.includes(id)}
                      onChange={(event) =>
                        setChosen(
                          event.target.checked
                            ? [...objectives, id]
                            : objectives.filter((value) => value !== id),
                        )
                      }
                    />
                    <span>{registry[id].label}</span>
                  </label>
                ))
              ) : (
                <p>
                  No non-energy targets are set for this date.{' '}
                  <Link className="text-link" to="/settings">
                    Set optional targets
                  </Link>
                  .
                </p>
              )}
            </fieldset>
            <p className="field-hint">
              All selected non-energy upper bounds are checked, even when not
              chosen as an objective. Candidates missing a required field are
              excluded. Energy is never minimized.
            </p>
            {mode === 'swap' && (
              <label className="field">
                <span>Logged food to replace</span>
                <select
                  value={selectedEntry?.id ?? ''}
                  onChange={(event) => setEntryId(event.target.value)}
                >
                  <option value="" disabled>
                    Choose an actual food entry
                  </option>
                  {entries.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.displayNameSnapshot} ·{' '}
                      {displayNutrient('1003', entry.grams)} · {entry.meal}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {mode === 'compare' && (
              <div className="coach-compare-source">
                <div>
                  <strong>{compareFood?.name ?? 'Choose a source food'}</strong>
                  <p className="field-hint">
                    This is a hypothetical food-detail alternative, not a logged
                    swap.
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={() => open({ kind: 'pick-compare' })}
                >
                  Choose comparison food
                </Button>
                <label className="field">
                  <span>Source comparison grams</span>
                  <input
                    type="number"
                    min="0.1"
                    max="500"
                    step="any"
                    value={grams}
                    onChange={(event) => setGrams(event.target.value)}
                  />
                </label>
              </div>
            )}
            {mode !== 'addition' && (
              <label className="field">
                <span>Documented comparable measure</span>
                <select
                  value={anchorId}
                  onChange={(event) => setAnchor(event.target.value)}
                >
                  <option value="" disabled>
                    No documented measure available
                  </option>
                  {portions.map((portion) => (
                    <option key={portion.id} value={portion.id}>
                      {portion.label} · {portion.grams} g per source unit
                    </option>
                  ))}
                </select>
                <small>
                  Same category, preparation and documented measure only. Equal
                  grams alone do not establish an equivalent meal. Check that
                  both foods serve the same purpose.
                </small>
              </label>
            )}
          </section>
          {notice && (
            <p className="save-status" role="status">
              {notice}
            </p>
          )}
          {error && (
            <p className="error-notice" role="alert">
              {error}
            </p>
          )}
          <div className="coach-section-title">
            <div>
              <span className="eyebrow">WHAT-IF COMPARISONS</span>
              <h2>
                {mode === 'addition'
                  ? 'Food additions to consider'
                  : mode === 'swap'
                    ? 'Alternatives to your logged portion'
                    : 'Alternatives to the preview portion'}
              </h2>
              <p>
                {ranking.eligible} foods have eligible evidence, required
                nutrient fields and comparable/practical portions ·{' '}
                {context.foods.length} local foods considered.
              </p>
            </div>
            <span className="status-tag">Up to 4 supported options</span>
          </div>
          {ranking.reason && (
            <section className="card coach-empty">
              <Leaf size={30} aria-hidden="true" />
              <h3>No supported comparison yet.</h3>
              <p data-testid="coach-empty-reason">{ranking.reason}</p>
              <div className="coach-card-actions">
                <Button variant="outline" asChild>
                  <Link to="/diary">
                    Review selected diary day{' '}
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </Button>
                <Button variant="ghost" asChild>
                  <Link to="/search">Browse local foods</Link>
                </Button>
              </div>
            </section>
          )}
          <GrokExplanation
            key={JSON.stringify({
              date,
              selection,
              items: ranking.items,
              goal: context.goal,
            })}
            items={ranking.items}
            goal={context.goal}
          />
          <div
            className="recommendation-list"
            role="region"
            aria-label="Food recommendations"
          >
            {ranking.items.map((item) => (
              <RecommendationCard
                key={item.id}
                item={item}
                goal={context.goal}
                busy={busy}
                helpful={context.feedback.some(
                  (feedback) =>
                    feedback.localDate === date &&
                    feedback.mode === mode &&
                    feedback.foodId === item.food.id &&
                    feedback.value === 'helpful',
                )}
                onFeedback={(value) => void feedback(item, value)}
                onPreview={() =>
                  open({
                    kind: 'confirm',
                    item: structuredClone(item),
                    selection: structuredClone(selection),
                    stamp: recommendationStamp(state, item),
                    state: { ...state, context: { ...context, foods: [] } },
                  })
                }
              />
            ))}
          </div>
          {dismissed > 0 && (
            <section className="card coach-dismissed">
              <p>
                {dismissed} foods dismissed for this day and comparison type.
              </p>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await restoreDismissed(date, mode);
                    setNotice('Dismissed suggestions restored for this day.');
                  } catch {
                    setError('Dismissed suggestions could not be restored.');
                  }
                }}
              >
                Restore dismissed suggestions
              </Button>
            </section>
          )}
          <section className="card coach-weekly">
            <div className="coach-card-heading">
              <div>
                <span className="eyebrow">PATTERNS, WITH CONTEXT</span>
                <h2>Selected targets across seven days</h2>
                <p>
                  {formatDate(state.days[0]!.date)} – {formatDate(date)} ·{' '}
                  {state.days.filter((day) => day.status === 'complete').length}{' '}
                  of {state.days.length} days complete
                </p>
              </div>
              <Link className="text-link" to="/insights">
                Explore insights <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            {!context.enabled ? (
              <p>Target analysis is turned off.</p>
            ) : !patterns.length ? (
              <p>Select a nutrient target to see historical comparisons.</p>
            ) : (
              <ul className="coach-patterns">
                {patterns.map((pattern) => (
                  <li key={pattern.id}>
                    <strong>{registry[pattern.id].label}</strong>
                    {pattern.comparable < 3 ? (
                      <p>
                        Insufficient information for a recurring pattern:{' '}
                        {pattern.comparable} comparable completed days; at least
                        3 are needed.
                      </p>
                    ) : (
                      <p>
                        {pattern.below} below selected lower target ·{' '}
                        {pattern.above} above selected upper bound · denominator{' '}
                        {pattern.comparable} completed days with known data and
                        effective targets.{' '}
                        {pattern.recurring
                          ? 'This comparison recurred on at least two days.'
                          : 'No recurring out-of-bound comparison in this sample.'}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="field-hint">
              Historical targets apply on each day. Unknown, partial and absent
              days are excluded with denominators shown. These comparisons do
              not diagnose deficiency or establish medical suitability.
            </p>
          </section>
          <footer className="coach-method">
            <ShieldCheck size={17} aria-hidden="true" />
            <p>
              General adult wellness comparisons only. USDA nutrition is
              distinct from your evidence notes. Unknown diet/allergen records
              are excluded whenever your restrictions require evidence.
              Independently check labels and cross-contact. Ranking stays local;
              optional Grok requires a separately approved preview. No
              price/availability inference or automatic diary edit.
            </p>
          </footer>
        </>
      )}
      <Dialog
        open={activeModal !== null}
        onOpenChange={(value) => {
          if (!value) close();
        }}
      >
        <DialogContent
          className="coach-dialog"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (trigger.current?.isConnected) trigger.current.focus();
            else document.querySelector<HTMLElement>('main')?.focus();
          }}
        >
          {activeModal?.kind === 'filters' && (
            <CoachFilters
              settings={activeModal.settings}
              notes={activeModal.notes}
              goalIds={activeModal.ids}
              onClose={close}
            />
          )}
          {(activeModal?.kind === 'pick-review' ||
            activeModal?.kind === 'pick-compare') && (
            <>
              <DialogTitle>
                {activeModal.kind === 'pick-review'
                  ? 'Choose food evidence to review'
                  : 'Choose comparison food'}
              </DialogTitle>
              <DialogDescription>
                Search actual local foods. Choosing a food does not log intake.
              </DialogDescription>
              <DiaryFoodPicker
                purpose="coach"
                catalogLink={false}
                onLeave={close}
                onPick={(food, usual) => {
                  if (activeModal.kind === 'pick-review')
                    setModal({ kind: 'review', food });
                  else {
                    setFoodId(food.id);
                    setGrams(String(usual));
                    setAnchor('');
                    setMode('compare');
                    close();
                  }
                }}
              />
            </>
          )}
          {activeModal?.kind === 'review' && (
            <FoodReviewEditor food={activeModal.food} onClose={close} />
          )}
          {activeModal?.kind === 'confirm' && (
            <Confirmation
              modal={activeModal}
              run={run}
              busy={busy}
              onClose={close}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
function Confirmation({
  modal,
  run,
  busy,
  onClose,
}: {
  modal: Extract<NonNullable<Modal>, { kind: 'confirm' }>;
  run: ReturnType<typeof useDiary>['run'];
  busy: boolean;
  onClose: () => void;
}) {
  const [meal, setMeal] = useState<Meal>(modal.item.entry?.meal ?? 'lunch'),
    [error, setError] = useState('');
  return (
    <>
      <DialogTitle>
        {modal.item.mode === 'swap'
          ? 'Confirm food swap'
          : 'Confirm food addition'}
      </DialogTitle>
      <DialogDescription>
        {modal.item.mode === 'swap'
          ? `Replace only ${modal.item.entry!.displayNameSnapshot} in ${modal.item.entry!.meal}. Other entries remain as recorded.`
          : 'Append this food as a new entry; nothing is removed.'}{' '}
        Date: {formatDate(modal.state.context.date)}. This will reopen the day
        as partial and supports Undo.
      </DialogDescription>
      <h3>{modal.item.food.name}</h3>
      <RecommendationFacts item={modal.item} goal={modal.state.context.goal} />
      {modal.item.mode === 'addition' && (
        <label className="field">
          <span>Destination meal</span>
          <select
            value={meal}
            onChange={(event) => setMeal(event.target.value as Meal)}
          >
            {meals.map((meal) => (
              <option key={meal} value={meal}>
                {meal[0]!.toUpperCase() + meal.slice(1)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="check-row">
        <input
          type="checkbox"
          required
          id="confirm-food-purpose"
          form="coach-confirm-form"
        />
        <span>
          I reviewed the portion and suitability for my meal, including labels
          and cross-contact where relevant.
        </span>
      </label>
      {error && (
        <p className="error-notice" role="alert">
          {error}
        </p>
      )}
      <form
        id="coach-confirm-form"
        onSubmit={async (event) => {
          event.preventDefault();
          const success = await run(() =>
            applyRecommendation(modal.item, modal.selection, modal.stamp, meal),
          );
          if (success) onClose();
          else
            setError(
              'Nothing was changed. Review the storage notice; if context changed, close this preview and open a fresh comparison.',
            );
        }}
      >
        <div className="dialog-actions">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={busy}
          >
            Keep diary unchanged
          </Button>
          <Button type="submit" disabled={busy}>
            {busy
              ? 'Saving…'
              : modal.item.mode === 'swap'
                ? 'Confirm swap in diary'
                : 'Confirm addition to diary'}
          </Button>
        </div>
      </form>
    </>
  );
}
