import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { usePreferences } from '@/app/preferences-context';
import { Button } from '@/components/ui/button';
import { preferencesSchema } from '@/lib/preferences';
import type { Preferences } from '@/lib/preferences';

export function PreferencesForm({
  onboarding = false,
  onComplete,
}: {
  onboarding?: boolean;
  onComplete?: () => void;
}) {
  const { preferences, update } = usePreferences();
  const [draft, setDraft] = useState<Preferences>(structuredClone(preferences));
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const id = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const targets = { ...draft.targets };
    for (const key of Object.keys(targets) as (keyof typeof targets)[]) {
      const input = form.get(key);
      if (typeof input === 'string')
        targets[key] = input.trim() === '' ? null : Number(input);
    }
    const result = preferencesSchema.safeParse({
      ...draft,
      targets,
      onboarded: onboarding || draft.onboarded,
    });
    if (!result.success) {
      setError('Use a positive target up to 100,000, or leave it blank.');
      setMessage('');
      return;
    }
    setMessage('');
    setSaving(true);
    const saved = await update(result.data);
    setSaving(false);
    setDraft(result.data);
    setError('');
    setMessage(
      saved
        ? 'Your preferences are saved on this device.'
        : 'Display preferences updated for this tab only; target history was not saved. See the storage notice.',
    );
    onComplete?.();
  }

  return (
    <form onSubmit={submit} className="preferences-form">
      <section className="settings-section">
        <div className="section-title">
          <h2>Your everyday preferences</h2>
          <p>A few small choices to make this space feel like yours.</p>
        </div>
        <div className="form-grid">
          <label className="field">
            <span>Appearance</span>
            <select
              value={draft.theme}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  theme: e.target.value as Preferences['theme'],
                })
              }
            >
              <option value="system">Match your device</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <label className="field">
            <span>Preferred units</span>
            <select
              value={draft.units}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  units: e.target.value as Preferences['units'],
                })
              }
            >
              <option value="metric">Metric (g, kg)</option>
              <option value="imperial">Imperial (oz, lb)</option>
            </select>
          </label>
          <label className="field">
            <span>Week starts on</span>
            <select
              value={draft.weekStart}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  weekStart: e.target.value as Preferences['weekStart'],
                })
              }
            >
              <option value="monday">Monday</option>
              <option value="sunday">Sunday</option>
            </select>
          </label>
        </div>
        <label className="check-row">
          <input
            type="checkbox"
            checked={draft.showCalories}
            onChange={(e) =>
              setDraft({ ...draft, showCalories: e.target.checked })
            }
          />
          <span>
            <strong>Show calories</strong>
            <small>Optional. You can focus on other nutrients instead.</small>
          </span>
        </label>
        <p className="field-hint">
          Appearance changes when you save. Nutrient quantities use source
          units; recorded portions always preserve their documented gram
          equivalence.
        </p>
      </section>
      <section className="settings-section">
        <div className="section-title">
          <h2>Food preferences</h2>
          <p>Optional notes for the way you eat.</p>
        </div>
        <label className="field">
          <span>Dietary preference</span>
          <select
            value={draft.diet}
            onChange={(e) =>
              setDraft({
                ...draft,
                diet: e.target.value as Preferences['diet'],
              })
            }
          >
            <option value="no-preference">No preference</option>
            <option value="vegetarian">Vegetarian</option>
            <option value="vegan">Vegan</option>
          </select>
        </label>
        <label className="field">
          <span>Allergies or ingredients to exclude</span>
          <textarea
            maxLength={500}
            rows={3}
            value={draft.exclusions}
            aria-describedby={`${id}-exclusions`}
            onChange={(e) => setDraft({ ...draft, exclusions: e.target.value })}
            placeholder="Optional — use your own words"
          />
        </label>
        <p className="field-hint" id={`${id}-exclusions`}>
          Applied in Coach through evidence-based filters. Review these notes as
          explicit exclusion terms in Coach before ranking. These notes do not
          verify allergy safety or cross-contact; always check food labels
          independently.
        </p>
      </section>
      <section className="settings-section">
        <div className="section-title">
          <h2>Targets, on your terms</h2>
          <p>No automatic calorie prescription. Leave any target blank.</p>
        </div>
        <label className="check-row">
          <input
            type="checkbox"
            checked={draft.targetsEnabled}
            onChange={(e) =>
              setDraft({ ...draft, targetsEnabled: e.target.checked })
            }
          />
          <span>
            <strong>Save my own daily targets</strong>
            <small>
              Show comparisons with your selected effective-dated targets.
              Simple target edits below apply from today; advanced targets and
              reference choices are in “Targets with a history.”
            </small>
          </span>
        </label>
        {draft.targetsEnabled && (
          <div className="form-grid target-fields">
            {(
              [
                'protein',
                'carbs',
                'fat',
                'fiber',
                ...(draft.showCalories ? (['energy'] as const) : []),
              ] as const
            ).map((key) => (
              <label className="field" key={key}>
                <span>
                  {key === 'energy'
                    ? 'Calories (kcal)'
                    : `${key[0]?.toUpperCase()}${key.slice(1)} (g)`}
                </span>
                <input
                  type="number"
                  name={key}
                  defaultValue={draft.targets[key] ?? ''}
                  min="0.001"
                  max="100000"
                  step="any"
                  inputMode="decimal"
                />
              </label>
            ))}
          </div>
        )}
      </section>
      {error && (
        <p className="error-notice" role="alert">
          {error}
        </p>
      )}
      <div className="form-footer">
        <Button type="submit" disabled={saving}>
          {saving
            ? 'Saving…'
            : onboarding
              ? 'Make yourself at home'
              : 'Save preferences'}
        </Button>
        <p role="status" aria-live="polite" className="save-status">
          {message || 'Only saved in this browser. Always editable.'}
        </p>
      </div>
    </form>
  );
}
