import { useState } from 'react';
import type { FormEvent } from 'react';
import type { CoachSettings } from '@/data/coach-models';
import { coachSettingsSchema } from '@/data/coach-models';
import { saveCoachSettings } from '@/data/coach-repository';
import type { NutrientId } from '@/data/models';
import { registry } from '@/data/models';
import { Button } from '@/components/ui/button';
import { DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { splitTerms } from './food-review';

export function CoachFilters({
  settings,
  notes,
  goalIds,
  onClose,
}: {
  settings: CoachSettings;
  notes: string;
  goalIds: NutrientId[];
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(structuredClone(settings)),
    [terms, setTerms] = useState(settings.excludedTerms.join(', ')),
    [ack, setAck] = useState(!notes || settings.acknowledgedNotes === notes);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (notes && (!ack || !splitTerms(terms).length))
        throw new Error(
          'Review your saved notes and enter every exclusion before saving.',
        );
      await saveCoachSettings(
        coachSettingsSchema.parse({
          ...draft,
          excludedTerms: splitTerms(terms),
          acknowledgedNotes: notes,
        }),
      );
      onClose();
    } catch (failure) {
      setError(
        failure instanceof Error && !('issues' in failure)
          ? failure.message
          : 'Use valid terms and weights within the shown limits.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <DialogTitle>Coach filters & priorities</DialogTitle>
      <DialogDescription>
        Saved locally. Your dietary preference in Settings is always enforced;
        this filter can only add restrictions. No nutrient or suitability data
        is inferred from food names.
      </DialogDescription>
      <form onSubmit={submit} className="coach-form">
        <label className="field">
          <span>Additional diet filter</span>
          <select
            value={draft.diet}
            onChange={(event) =>
              setDraft({
                ...draft,
                diet: event.target.value as CoachSettings['diet'],
              })
            }
          >
            <option value="all">No extra restriction</option>
            <option value="vegetarian">Vegetarian evidence required</option>
            <option value="vegan">Vegan evidence required</option>
          </select>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={draft.allergySensitive}
            onChange={(event) =>
              setDraft({ ...draft, allergySensitive: event.target.checked })
            }
          />
          <span>
            <strong>Allergy-sensitive filtering</strong>
            <small>
              Exclude unknown allergen evidence. Independently verify labels and
              cross-contact; no allergy-safety claim.
            </small>
          </span>
        </label>
        {notes && (
          <div className="coach-notes">
            <strong>Your saved exclusion notes</strong>
            <p>{notes}</p>
            <label className="check-row">
              <input
                type="checkbox"
                checked={ack}
                onChange={(event) => setAck(event.target.checked)}
              />
              <span>
                I reviewed these notes and entered all relevant exclusion terms
                below.
              </span>
            </label>
          </div>
        )}
        <label className="field">
          <span>Excluded ingredients / allergens</span>
          <textarea
            rows={3}
            value={terms}
            maxLength={4000}
            onChange={(event) => setTerms(event.target.value)}
          />
        </label>
        <p className="field-hint">
          Separate terms with commas, semicolons or newlines; include relevant
          aliases. Conservative text matching uses reviewed ingredients and
          declared allergens only. Any exclusion requires both lists to be
          reviewed; unknown foods are excluded.
        </p>
        <label className="check-row">
          <input
            type="checkbox"
            checked={draft.preferredOnly}
            onChange={(event) =>
              setDraft({ ...draft, preferredOnly: event.target.checked })
            }
          />
          <span>
            <strong>Preferred foods only</strong>
            <small>Use foods you marked as favorites.</small>
          </span>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={draft.familiar}
            onChange={(event) =>
              setDraft({ ...draft, familiar: event.target.checked })
            }
          />
          <span>
            <strong>Small preference for familiar foods</strong>
            <small>
              Favorites and logged foods may break close comparisons; they
              cannot rescue a non-improving option.
            </small>
          </span>
        </label>
        <fieldset>
          <legend>Goal priorities</legend>
          <div className="form-grid">
            {goalIds.map((id) => (
              <label className="field" key={id}>
                <span>{registry[id].label} weight</span>
                <input
                  type="number"
                  min="0.25"
                  max="4"
                  step="0.25"
                  value={draft.weights[id] ?? 1}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      weights: {
                        ...draft.weights,
                        [id]: Number(event.target.value),
                      },
                    })
                  }
                />
              </label>
            ))}
          </div>
        </fieldset>
        <div className="form-grid">
          <label className="field">
            <span>Upper-bound tradeoff penalty</span>
            <input
              type="number"
              min="1"
              max="5"
              step="0.25"
              value={draft.tradeoffPenalty}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  tradeoffPenalty: Number(event.target.value),
                })
              }
            />
          </label>
          <label className="field">
            <span>Same-category variety penalty</span>
            <input
              type="number"
              min="0"
              max="0.1"
              step="0.01"
              value={draft.diversityPenalty}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  diversityPenalty: Number(event.target.value),
                })
              }
            />
          </label>
        </div>
        <p className="field-hint">
          Versioned algorithm weights express your comparison priorities, not
          medical recommendations. Energy is not optimized. Required nutrient
          fields must be known for every candidate.
        </p>
        {error && (
          <p className="error-notice" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={busy}
          >
            Cancel filters
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save coach filters'}
          </Button>
        </div>
      </form>
    </>
  );
}
