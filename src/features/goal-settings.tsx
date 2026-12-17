import { useState } from 'react';
import type { FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/data/database';
import { usePreferences } from '@/app/preferences-context';
import { useDiary } from '@/app/diary-context';
import { appendGoalProfile } from '@/data/goals-repository';
import { goalProfileSchema, goalSchema } from '@/data/diary-models';
import type { GoalMap, GoalProfile, NutrientGoal } from '@/data/diary-models';
import { nutrientIds, registry } from '@/data/models';
import type { NutrientId } from '@/data/models';
import { applicableGoals, goalCaption } from '@/domain/diary';
import { adultReferenceGoals } from '@/domain/reference-goals';
import { formatDate } from '@/domain/dates';
import { Button } from '@/components/ui/button';

export function GoalSettings() {
  const profiles = useLiveQuery(
    async () =>
      (await db.goalProfiles.toArray()).map((profile) =>
        goalProfileSchema.parse(profile),
      ),
    [],
  );
  return (
    <section className="card goal-settings">
      <div className="card-heading">
        <div>
          <h2>Targets with a history</h2>
          <p>Choose an effective date. Previous revisions are retained.</p>
        </div>
      </div>
      {profiles === undefined ? (
        <p role="status">Reading target history…</p>
      ) : (
        <GoalEditor profiles={profiles} />
      )}
    </section>
  );
}
function GoalEditor({ profiles }: { profiles: GoalProfile[] }) {
  const { date } = useDiary(),
    { preferences } = usePreferences();
  const initial = applicableGoals(profiles, date);
  const [effective, setEffective] = useState(date),
    [draft, setDraft] = useState<GoalMap>(initial?.goals ?? {}),
    [context, setContext] = useState<GoalProfile['referenceContext']>(
      initial?.referenceContext ?? null,
    );
  const [selectedNutrient, setNutrient] = useState<NutrientId>('1003'),
    [kind, setKind] = useState<NutrientGoal['kind']>('minimum'),
    [lower, setLower] = useState(''),
    [upper, setUpper] = useState('');
  const [age, setAge] = useState(''),
    [lifeStage, setLifeStage] = useState(''),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const nutrient =
    !preferences.showCalories && selectedNutrient === '1008'
      ? '1003'
      : selectedNutrient;
  const current = applicableGoals(profiles, effective);
  function invalidateReferences() {
    setDraft(
      Object.fromEntries(
        Object.entries(draft).filter(([, goal]) => goal.source !== 'nih-dri'),
      ),
    );
    setContext(null);
    setMessage(
      'Reference targets are removed from the preview until a supported context is applied again.',
    );
  }
  function editTarget(event: FormEvent) {
    event.preventDefault();
    const result = goalSchema.safeParse({
      kind,
      min: kind === 'maximum' ? null : Number(lower),
      max: kind === 'minimum' ? null : Number(upper),
      upperLimit: null,
      source: 'manual',
      referenceVersion: null,
      referenceUrl: null,
    });
    if (!result.success) {
      setError(
        'Enter positive bounds up to 100,000. The lower bound cannot exceed the upper.',
      );
      return;
    }
    setDraft({ ...draft, [nutrient]: result.data });
    setError('');
    setMessage(
      'Target added to the preview. Save the full profile below to persist it.',
    );
  }
  async function save() {
    setMessage('');
    setBusy(true);
    setError('');
    try {
      await appendGoalProfile({
        effectiveFrom: effective,
        goals: draft,
        referenceContext: Object.values(draft).some(
          (goal) => goal.source === 'nih-dri',
        )
          ? context
          : null,
      });
      setMessage(
        `Target profile saved, effective ${formatDate(effective)}. Earlier revisions are retained.`,
      );
    } catch {
      setError(
        'Target profile could not be saved. Check the date and bounds; previous profiles are preserved.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="goal-editor stack">
      <p className="field-hint">
        {preferences.targetsEnabled
          ? 'Daily comparisons are enabled.'
          : 'Daily comparisons are off. Enable “Save my own daily targets” in preferences to display them.'}{' '}
        Saving here does not change the display toggle.
      </p>
      <label className="field">
        <span>Targets effective from</span>
        <input
          aria-label="Targets effective from"
          type="date"
          required
          min="1900-01-01"
          max="2100-12-31"
          value={effective}
          onChange={(e) => setEffective(e.target.value)}
        />
      </label>
      <p className="field-hint">
        {current
          ? `Currently applies: revision ${current.sequence}, effective ${formatDate(current.effectiveFrom)}.`
          : 'No saved profile applies to this date.'}{' '}
        Backdating deliberately changes comparisons from that date until the
        next profile. Diary snapshots are unchanged.
      </p>
      <Button
        variant="outline"
        onClick={() => {
          setDraft(current?.goals ?? {});
          setContext(current?.referenceContext ?? null);
          setMessage('Loaded the profile for the selected effective date.');
        }}
      >
        Load targets for this date
      </Button>
      <form onSubmit={editTarget} className="stack">
        <label className="field">
          <span>Nutrient target</span>
          <select
            aria-label="Nutrient target"
            value={nutrient}
            onChange={(e) => {
              setNutrient(e.target.value as NutrientId);
              setLower('');
              setUpper('');
            }}
          >
            {nutrientIds
              .filter((id) => preferences.showCalories || id !== '1008')
              .map((id) => (
                <option key={id} value={id}>
                  {registry[id].label} ({registry[id].unit})
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          <span>Target type</span>
          <select
            aria-label="Target type"
            value={kind}
            onChange={(e) => setKind(e.target.value as NutrientGoal['kind'])}
          >
            <option value="minimum">Intake aim</option>
            <option value="maximum">Upper limit</option>
            <option value="range">Range</option>
          </select>
        </label>
        <div className="form-grid">
          {kind !== 'maximum' && (
            <label className="field">
              <span>Lower / aim ({registry[nutrient].unit})</span>
              <input
                aria-label="Target lower or aim"
                type="number"
                min="0.001"
                max="100000"
                step="any"
                required
                value={lower}
                onChange={(e) => setLower(e.target.value)}
              />
            </label>
          )}
          {kind !== 'minimum' && (
            <label className="field">
              <span>Upper ({registry[nutrient].unit})</span>
              <input
                aria-label="Target upper"
                type="number"
                min="0.001"
                max="100000"
                step="any"
                required
                value={upper}
                onChange={(e) => setUpper(e.target.value)}
              />
            </label>
          )}
        </div>
        <div className="entry-actions">
          <Button type="submit" variant="outline">
            Set target in preview
          </Button>
          <Button
            variant="ghost"
            disabled={!draft[nutrient]}
            onClick={() => {
              const next = { ...draft };
              delete next[nutrient];
              setDraft(next);
              setMessage(
                'Target removed from preview. Save the profile to persist.',
              );
            }}
          >
            Clear selected nutrient
          </Button>
        </div>
      </form>
      <details className="reference-picker">
        <summary>Optional adult DRI references</summary>
        <p className="field-hint">
          Only calcium and vitamin D for general adults aged 19–50 are bundled.
          These published values are the same in male/female columns for this
          age band, so sex is not required. Other ages, pregnancy/lactation and
          clinical diets are outside this reference option. No calorie
          prescription or supplement advice.
        </p>
        <label className="field">
          <span>Reference age band</span>
          <select
            aria-label="Reference age band"
            value={age}
            onChange={(e) => {
              setAge(e.target.value);
              invalidateReferences();
            }}
          >
            <option value="">Not specified</option>
            <option value="19-50">19–50 years</option>
            <option value="other">Another age band</option>
          </select>
        </label>
        <label className="field">
          <span>Reference life stage</span>
          <select
            aria-label="Reference life stage"
            value={lifeStage}
            onChange={(e) => {
              setLifeStage(e.target.value);
              invalidateReferences();
            }}
          >
            <option value="">Not specified</option>
            <option value="general-adult">
              General adult; not pregnant/lactating or following a clinical diet
            </option>
            <option value="unsupported">
              Pregnancy, lactation or clinical diet
            </option>
          </select>
        </label>
        <Button
          variant="outline"
          disabled={age !== '19-50' || lifeStage !== 'general-adult'}
          onClick={() => {
            try {
              setDraft({ ...draft, ...adultReferenceGoals(age, lifeStage) });
              setContext({ ageBand: '19-50', lifeStage: 'general-adult' });
              setMessage(
                'Calcium and vitamin D references added to preview. Review before saving.',
              );
              setError('');
            } catch (failure) {
              setError(
                failure instanceof Error
                  ? failure.message
                  : 'Unsupported reference context.',
              );
            }
          }}
        >
          Use reviewed references in preview
        </Button>
        <p className="field-hint">
          RDA is a reference intake aim; UL is an upper limit across sources,
          not a goal to reach. These diary comparisons cannot establish
          nutritional status.{' '}
          <a
            className="text-link"
            href="https://ods.od.nih.gov/factsheets/Calcium-Healthprofessional/"
            target="_blank"
            rel="noreferrer"
          >
            NIH calcium tables
          </a>{' '}
          ·{' '}
          <a
            className="text-link"
            href="https://ods.od.nih.gov/factsheets/VitaminD-HealthProfessional/"
            target="_blank"
            rel="noreferrer"
          >
            NIH vitamin D tables
          </a>
          . NASEM 2011, reviewed December 17, 2026. Values are bundled; no
          runtime lookup.
        </p>
      </details>
      <div className="goal-preview">
        <h3>Profile preview</h3>
        {!Object.keys(draft).length ? (
          <p className="field-hint">
            No targets. Saving this profile explicitly unsets targets from the
            selected effective date.
          </p>
        ) : (
          <ul>
            {nutrientIds
              .filter(
                (id) =>
                  draft[id] && (preferences.showCalories || id !== '1008'),
              )
              .map((id) => (
                <li key={id}>
                  <strong>{registry[id].label}</strong>
                  <span>{goalCaption(draft[id]!, registry[id].unit)}</span>
                  <small>
                    {draft[id]!.source}
                    {draft[id]!.referenceVersion
                      ? ` · ${draft[id]!.referenceVersion}`
                      : ''}
                  </small>
                </li>
              ))}
          </ul>
        )}
        {!preferences.showCalories && draft['1008'] && (
          <p className="field-hint">
            A hidden calorie target is retained; enable calorie display to
            review/edit it.
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="error-notice">
          {error}
        </p>
      )}
      <Button disabled={busy || !effective} onClick={() => void save()}>
        {busy ? 'Saving…' : 'Save target profile'}
      </Button>
      <p role="status" className="field-hint">
        {message}
      </p>
      <details>
        <summary>Saved target revisions ({profiles.length})</summary>
        <ul className="goal-history">
          {[...profiles]
            .sort((a, b) => b.sequence - a.sequence)
            .map((profile) => (
              <li key={profile.id}>
                Revision {profile.sequence} · effective{' '}
                {formatDate(profile.effectiveFrom)} ·{' '}
                {Object.keys(profile.goals).length} selected targets · saved{' '}
                {profile.createdAt}
              </li>
            ))}
        </ul>
      </details>
    </div>
  );
}
