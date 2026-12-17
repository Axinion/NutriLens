import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { useDiary } from '@/app/diary-context';
import type { DiaryEntry } from '@/data/diary-models';
import { meals } from '@/data/entry-values';
import type { Meal } from '@/data/entry-values';
import type { MealTemplate } from '@/data/template-models';
import { saveMealTemplate } from '@/data/template-repository';
import { recipeLibrary } from '@/data/recipe-repository';
import {
  createEntry,
  createRecipeEntry,
  rescaleEntry,
} from '@/data/diary-repository';
import { calculateRecipe } from '@/domain/recipes';
import { summarizeEntries } from '@/domain/diary';
import { displayNutrient } from '@/domain/nutrients';
import { DiaryFoodPicker } from './diary-food-picker';

export function TemplateEditorDialog({
  source,
  initialEntries = [],
  onClose,
  onSaved,
  restoreFocus,
}: {
  source: MealTemplate | null;
  initialEntries?: DiaryEntry[];
  onClose: () => void;
  onSaved: () => void;
  restoreFocus: (event: Event) => void;
}) {
  const { date } = useDiary();
  const [name, setName] = useState(source?.name ?? ''),
    [rows, setRows] = useState(() =>
      (source?.entries ?? initialEntries).map((entry) => ({
        entry,
        grams: String(entry.grams),
        meal: entry.meal,
      })),
    ),
    [picker, setPicker] = useState(false),
    [recipeId, setRecipeId] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [discard, setDiscard] = useState(false);
  const library = useLiveQuery(() => recipeLibrary(), []),
    initial = useRef(JSON.stringify({ name, rows }));
  let entries: DiaryEntry[] | null = null,
    previewError = '';
  try {
    entries = rows.map((row) =>
      rescaleEntry(row.entry, {
        localDate: row.entry.localDate,
        meal: row.meal,
        grams: Number(row.grams),
      }),
    );
  } catch (failure) {
    previewError =
      failure instanceof Error && !failure.message.startsWith('[')
        ? failure.message
        : 'Each item needs a positive measured weight up to 100,000 g.';
  }
  const summary = entries ? summarizeEntries(entries) : null;
  function close() {
    if (busy) return;
    if (initial.current !== JSON.stringify({ name, rows })) setDiscard(true);
    else onClose();
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!entries?.length) {
      setError(
        previewError || 'Add at least one food or recipe before saving.',
      );
      return;
    }
    setBusy(true);
    setError('');
    try {
      await saveMealTemplate({ name, entries }, source);
      onSaved();
    } catch (failure) {
      setError(
        failure instanceof Error && !failure.message.startsWith('[')
          ? failure.message
          : 'Template needs a name and 1–100 valid items. Previous data is preserved.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="template-editor-dialog"
        onCloseAutoFocus={restoreFocus}
      >
        <DialogTitle>
          {source ? 'Edit meal template' : 'Create a meal template'}
        </DialogTitle>
        <DialogDescription>
          Save measured food and recipe snapshots for another day. Saving this
          template does not add intake; logging requires a separate
          confirmation.
        </DialogDescription>
        <form onSubmit={submit} className="stack">
          <label className="field">
            <span>Meal template name</span>
            <input
              aria-label="Meal template name"
              required
              maxLength={500}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="entry-actions">
            <Button
              type="button"
              variant="outline"
              disabled={busy || rows.length >= 100}
              onClick={() => setPicker(!picker)}
            >
              {picker ? 'Close template food search' : 'Add food to template'}
            </Button>
          </div>
          {picker && (
            <div className="ingredient-picker">
              <DiaryFoodPicker
                catalogLink={false}
                onLeave={() => setPicker(false)}
                onPick={(food, grams) => {
                  setRows([
                    ...rows,
                    {
                      entry: createEntry(food, {
                        localDate: date,
                        meal: 'breakfast',
                        grams,
                      }),
                      grams: String(grams),
                      meal: 'breakfast',
                    },
                  ]);
                  setPicker(false);
                }}
              />
            </div>
          )}
          <div className="template-recipe-picker">
            <label className="field">
              <span>Saved recipe for template</span>
              <select
                aria-label="Saved recipe for template"
                value={recipeId}
                onChange={(e) => setRecipeId(e.target.value)}
              >
                <option value="">Choose a saved recipe</option>
                {library?.map((item) => (
                  <option key={item.header.id} value={item.header.id}>
                    {item.revision.name} · revision {item.revision.number}
                  </option>
                ))}
              </select>
            </label>
            <Button
              type="button"
              variant="outline"
              disabled={busy || !recipeId || rows.length >= 100}
              onClick={() => {
                const selected = library?.find(
                  (item) => item.header.id === recipeId,
                );
                if (!selected) return;
                const grams =
                  calculateRecipe(selected.revision).servingGrams ?? 100;
                setRows([
                  ...rows,
                  {
                    entry: createRecipeEntry(selected.revision, {
                      localDate: date,
                      meal: 'breakfast',
                      grams,
                    }),
                    grams: String(grams),
                    meal: 'breakfast',
                  },
                ]);
                setRecipeId('');
              }}
            >
              Add recipe to template
            </Button>
          </div>
          {!library?.length && (
            <p className="field-hint">
              No saved recipes yet. You can assemble this template from local
              foods or save a recipe first.
            </p>
          )}
          <ol className="template-items" aria-label="Meal template items">
            {rows.map((row, index) => (
              <li key={row.entry.id}>
                <div>
                  <strong>{row.entry.displayNameSnapshot}</strong>
                  <p className="field-hint">
                    {row.entry.schemaVersion === 1
                      ? `${row.entry.foodId} · ${row.entry.sourceVersion}`
                      : `Recipe revision ${row.entry.recipeSnapshot.number} · ${row.entry.recipeSnapshot.id}`}
                  </p>
                </div>
                <div className="form-grid">
                  <label className="field">
                    <span>Template item {index + 1} grams</span>
                    <input
                      aria-label={`Template item ${index + 1} grams`}
                      type="number"
                      required
                      min="0.001"
                      max="100000"
                      step="any"
                      value={row.grams}
                      onChange={(e) =>
                        setRows(
                          rows.map((item, i) =>
                            i === index
                              ? { ...item, grams: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Template item {index + 1} meal</span>
                    <select
                      aria-label={`Template item ${index + 1} meal`}
                      value={row.meal}
                      onChange={(e) =>
                        setRows(
                          rows.map((item, i) =>
                            i === index
                              ? { ...item, meal: e.target.value as Meal }
                              : item,
                          ),
                        )
                      }
                    >
                      {meals.map((meal) => (
                        <option key={meal} value={meal}>
                          {meal}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setRows(rows.filter((_, i) => i !== index))}
                >
                  Remove template item {index + 1}
                </Button>
              </li>
            ))}
          </ol>
          {!rows.length && (
            <p className="inline-recipe-empty">
              No template items. Add local foods, saved recipes, or capture a
              meal/day from your diary.
            </p>
          )}
          {previewError && (
            <p role="status" className="field-hint">
              {previewError}
            </p>
          )}
          {summary && (
            <p className="field-hint">
              Preview: {summary.count} items · Protein{' '}
              {displayNutrient('1003', summary.known['1003'])}
              {summary.known['1003'] !== null &&
              summary.coverage['1003'] < 0.999999
                ? ' known subtotal'
                : ''}{' '}
              · Fiber {displayNutrient('1079', summary.known['1079'])}
              {summary.known['1079'] !== null &&
              summary.coverage['1079'] < 0.999999
                ? ' known subtotal'
                : ''}
              . Weights use the saved source data, not later catalog or recipe
              edits.
            </p>
          )}
          {error && (
            <p role="alert" className="error-notice">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={close}
            >
              Cancel template edit
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save meal template'}
            </Button>
          </div>
        </form>
        <Dialog open={discard} onOpenChange={setDiscard}>
          <DialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              document
                .querySelector<HTMLInputElement>(
                  '.template-editor-dialog input',
                )
                ?.focus();
            }}
          >
            <DialogTitle>Discard template changes?</DialogTitle>
            <DialogDescription>
              Unsaved names, items and weights will be discarded. Saved
              templates and diary entries remain unchanged.
            </DialogDescription>
            <div className="dialog-actions">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDiscard(false)}
              >
                Keep editing template
              </Button>
              <Button type="button" onClick={onClose}>
                Discard template changes
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
