import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { BookOpen, Plus, Utensils, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { db } from '@/data/database';
import {
  recipeLibrary,
  duplicateRecipe,
  deleteRecipe,
} from '@/data/recipe-repository';
import type { RecipeHeader, RecipeRevision } from '@/data/recipe-models';
import { mealTemplateSchema } from '@/data/template-models';
import type { MealTemplate } from '@/data/template-models';
import {
  saveMealTemplate,
  deleteMealTemplate,
} from '@/data/template-repository';
import { diaryEntrySchema } from '@/data/diary-models';
import { calculateRecipe } from '@/domain/recipes';
import { summarizeEntries } from '@/domain/diary';
import { displayNutrient } from '@/domain/nutrients';
import { formatDate } from '@/domain/dates';
import { RecipeEditorDialog } from './recipe-editor';
import { RecipeDetailDialog } from './recipe-detail';
import { RecipeLogButton } from './recipe-log';
import { TemplateEditorDialog } from './template-editor';
import { TemplateLogButton } from './template-log';
import { SaveTemplateButton } from './save-template-button';

async function recentMeals() {
  return db.transaction('r', db.diaryEntries, async () => {
    const recent = await db.diaryEntries
        .orderBy('createdAt')
        .reverse()
        .limit(200)
        .toArray(),
      keys = new Map<
        string,
        { date: string; meal: (typeof recent)[number]['meal'] }
      >();
    for (const entry of recent) {
      const key = `${entry.localDate}/${entry.meal}`;
      if (!keys.has(key))
        keys.set(key, { date: entry.localDate, meal: entry.meal });
      if (keys.size >= 6) break;
    }
    return Promise.all(
      [...keys.values()].map(async (key) => ({
        ...key,
        entries: (
          await db.diaryEntries
            .where('[localDate+meal]')
            .equals([key.date, key.meal])
            .sortBy('createdAt')
        ).map((entry) => diaryEntrySchema.parse(entry)),
      })),
    );
  });
}
export function RecipesPage() {
  const library = useLiveQuery(() => recipeLibrary(), []),
    templates = useLiveQuery(
      async () =>
        (await db.mealTemplates.toArray())
          .map((item) => mealTemplateSchema.parse(item))
          .sort(
            (a, b) =>
              b.updatedAt.localeCompare(a.updatedAt) ||
              a.id.localeCompare(b.id),
          ),
      [],
    ),
    recent = useLiveQuery(recentMeals, []);
  const [tab, setTab] = useState<'recipes' | 'templates'>('recipes'),
    [query, setQuery] = useState(''),
    [editor, setEditor] = useState<
      { header: RecipeHeader; revision: RecipeRevision } | 'new' | null
    >(null),
    [detail, setDetail] = useState<RecipeRevision | null>(null),
    [templateEditor, setTemplateEditor] = useState<MealTemplate | 'new' | null>(
      null,
    ),
    [remove, setRemove] = useState<
      | { kind: 'recipe'; value: RecipeHeader }
      | { kind: 'template'; value: MealTemplate }
      | null
    >(null),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [error, setError] = useState('');
  const trigger = useRef<HTMLElement | null>(null);
  const capture = (element: HTMLElement) => {
    trigger.current = element;
  };
  const restoreFocus = (event: Event) => {
    event.preventDefault();
    if (trigger.current?.isConnected) trigger.current.focus();
    else
      document.getElementById('main-content')?.focus({ preventScroll: true });
  };
  const list = library?.filter((item) =>
      item.revision.name
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
    ),
    savedTemplates = templates?.filter((item) =>
      item.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
    );
  async function duplicate(item: {
    header: RecipeHeader;
    revision: RecipeRevision;
  }) {
    setBusy(true);
    setError('');
    try {
      await duplicateRecipe(item.revision);
      setNotice('Recipe duplicated locally. No diary entries were added.');
    } catch {
      setError(
        'The recipe could not be duplicated. Previous data is preserved.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">FROM YOUR KITCHEN, WITH CONTEXT</span>
          <h1>Recipes</h1>
          <p>Your ingredients. Measured portions. Saved on this device.</p>
        </div>
        <Button
          type="button"
          onClick={(event) => {
            capture(event.currentTarget);
            if (tab === 'recipes') setEditor('new');
            else setTemplateEditor('new');
          }}
        >
          <Plus size={17} aria-hidden="true" />
          {tab === 'recipes' ? 'Create recipe' : 'Create meal template'}
        </Button>
      </div>
      <section className="recipe-intro">
        <span className="feature-icon">
          <BookOpen size={25} aria-hidden="true" />
        </span>
        <div>
          <h2>A little more familiar.</h2>
          <p>
            Build from real local foods and your measured cooked yield. No
            preset nutrition for homemade dishes. Edits preserve the recipe
            versions already in your diary.
          </p>
        </div>
      </section>
      <div className="recipe-library-toolbar">
        <div role="group" aria-label="Recipe library view">
          <Button
            type="button"
            variant={tab === 'recipes' ? 'default' : 'outline'}
            aria-pressed={tab === 'recipes'}
            onClick={() => setTab('recipes')}
          >
            Your recipes
          </Button>
          <Button
            type="button"
            variant={tab === 'templates' ? 'default' : 'outline'}
            aria-pressed={tab === 'templates'}
            onClick={() => setTab('templates')}
          >
            Meal templates
          </Button>
        </div>
        <label className="field">
          <span className="sr-only">Search saved recipes or templates</span>
          <input
            type="search"
            aria-label="Search saved recipes or templates"
            maxLength={200}
            placeholder="Find something you saved…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      {notice && (
        <p role="status" className="catalog-status">
          {notice}
        </p>
      )}
      {error && !remove && (
        <p role="alert" className="error-notice">
          {error}
        </p>
      )}
      {tab === 'recipes' ? (
        <section aria-label="Saved recipes">
          <div className="section-heading">
            <h2>Your recipe collection</h2>
            <span className="field-hint">
              {library === undefined
                ? 'Loading…'
                : `${library.length} saved recipes`}
            </span>
          </div>
          {library === undefined ? (
            <p role="status">Reading local recipes…</p>
          ) : !list?.length ? (
            <div className="card recipe-empty">
              <Utensils size={32} aria-hidden="true" />
              <h3>
                {library.length
                  ? 'No recipes match that search.'
                  : 'Your kitchen starts here.'}
              </h3>
              <p>
                {library.length
                  ? 'Try a different name or clear the search.'
                  : 'Create your first recipe from measured ingredients. Nutrition stays unknown wherever source data is missing.'}
              </p>
              <Link className="text-link" to="/search">
                Explore local ingredients{' '}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="recipe-grid">
              {list.map((item) => {
                const math = calculateRecipe(item.revision);
                return (
                  <article
                    className="card recipe-card"
                    key={item.header.id}
                    aria-label={item.revision.name}
                  >
                    <span className="eyebrow">
                      YOUR RECIPE · REVISION {item.revision.number}
                    </span>
                    <h3>{item.revision.name}</h3>
                    <p>
                      {item.revision.ingredients.length} ingredients ·{' '}
                      {item.revision.finalYieldGrams} g cooked yield
                      {item.revision.servingCount === null
                        ? ' · Serving count unset'
                        : ` · ${item.revision.servingCount} servings`}
                    </p>
                    <p className="recipe-card-nutrients">
                      Per 100 g · Protein{' '}
                      {displayNutrient('1003', math.knownPer100g['1003'])}
                      {math.knownPer100g['1003'] !== null &&
                      math.coverage['1003'] < 0.999999
                        ? ' known subtotal'
                        : ''}{' '}
                      · Fiber{' '}
                      {displayNutrient('1079', math.knownPer100g['1079'])}
                      {math.knownPer100g['1079'] !== null &&
                      math.coverage['1079'] < 0.999999
                        ? ' known subtotal'
                        : ''}
                    </p>
                    <div className="recipe-card-actions">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={(event) => {
                          capture(event.currentTarget);
                          setDetail(item.revision);
                        }}
                      >
                        View recipe
                      </Button>
                      <RecipeLogButton recipe={item.revision} />
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={(event) => {
                          capture(event.currentTarget);
                          setEditor(item);
                        }}
                      >
                        Edit current recipe
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void duplicate(item)}
                      >
                        Duplicate recipe
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={(event) => {
                          capture(event.currentTarget);
                          setRemove({ kind: 'recipe', value: item.header });
                        }}
                      >
                        Delete recipe
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section aria-label="Saved meal templates">
          <div className="section-heading">
            <h2>Meal templates</h2>
            <span className="field-hint">
              {templates === undefined
                ? 'Loading…'
                : `${templates.length} saved templates`}
            </span>
          </div>
          {templates === undefined ? (
            <p role="status">Reading local meal templates…</p>
          ) : !savedTemplates?.length ? (
            <div className="card recipe-empty">
              <Utensils size={32} aria-hidden="true" />
              <h3>
                {templates.length
                  ? 'No matching meal templates.'
                  : 'Keep a meal for another day.'}
              </h3>
              <p>
                Create a reusable mix of foods and recipes, or save a recorded
                meal/day from the diary. A template stores the source snapshots
                you reviewed.
              </p>
            </div>
          ) : (
            <div className="recipe-grid">
              {savedTemplates.map((item) => {
                const summary = summarizeEntries(item.entries);
                return (
                  <article
                    className="card recipe-card"
                    key={item.id}
                    aria-label={item.name}
                  >
                    <span className="eyebrow">SAVED MEAL TEMPLATE</span>
                    <h3>{item.name}</h3>
                    <p>
                      {item.entries.length} saved items · Protein{' '}
                      {displayNutrient('1003', summary.known['1003'])}
                      {summary.known['1003'] !== null &&
                      summary.coverage['1003'] < 0.999999
                        ? ' known subtotal'
                        : ''}
                    </p>
                    <ul className="template-card-items">
                      {item.entries.map((entry) => (
                        <li key={entry.id}>
                          {entry.displayNameSnapshot} · {entry.grams} g
                        </li>
                      ))}
                    </ul>
                    <div className="recipe-card-actions">
                      <TemplateLogButton
                        entries={item.entries}
                        name={item.name}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={(event) => {
                          capture(event.currentTarget);
                          setTemplateEditor(item);
                        }}
                      >
                        Edit meal template
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setError('');
                          try {
                            await saveMealTemplate(
                              {
                                name: `${item.name.slice(0, 490)} (copy)`,
                                entries: item.entries,
                              },
                              null,
                            );
                            setNotice('Meal template duplicated locally.');
                          } catch {
                            setError(
                              'Template duplication failed. Previous data is preserved.',
                            );
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        Duplicate meal template
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={(event) => {
                          capture(event.currentTarget);
                          setRemove({ kind: 'template', value: item });
                        }}
                      >
                        Delete meal template
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <section className="recent-meals card">
            <div className="card-heading">
              <div>
                <h2>Recent recorded meals</h2>
                <p>Copy a previous meal or keep it as a reusable template.</p>
              </div>
            </div>
            {recent === undefined ? (
              <p role="status">Reading recent meals…</p>
            ) : !recent.length ? (
              <p className="inline-recipe-empty">
                Recorded meals will appear here after you log food. An empty
                diary does not mean zero intake.
              </p>
            ) : (
              <ul>
                {recent.map((item) => (
                  <li key={`${item.date}/${item.meal}`}>
                    <div>
                      <h3>
                        {item.meal[0]!.toUpperCase() + item.meal.slice(1)} ·{' '}
                        {formatDate(item.date)}
                      </h3>
                      <p className="field-hint">
                        {item.entries.length} entries ·{' '}
                        {item.entries
                          .map((entry) => entry.displayNameSnapshot)
                          .join(', ')}
                      </p>
                    </div>
                    <div className="entry-actions">
                      <TemplateLogButton
                        entries={item.entries}
                        name={`${item.meal} · ${formatDate(item.date)}`}
                        label="Log previous meal"
                      />
                      <SaveTemplateButton
                        entries={item.entries}
                        label="Save this meal as template"
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </section>
      )}
      <p className="search-footnote">
        Recipes use measured yield; cooking and retention remain approximate. No
        dietary/allergen suitability is inferred. Source changes do not rewrite
        saved recipe ingredients, templates or diary history. Full
        backup/recovery is a later phase.
      </p>
      {editor !== null && (
        <RecipeEditorDialog
          source={editor === 'new' ? null : editor}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            setNotice(
              'Recipe saved locally. Existing diary snapshots are unchanged.',
            );
          }}
          restoreFocus={restoreFocus}
        />
      )}
      {detail && (
        <RecipeDetailDialog
          initial={detail}
          onClose={() => setDetail(null)}
          restoreFocus={restoreFocus}
        />
      )}
      {templateEditor !== null && (
        <TemplateEditorDialog
          source={templateEditor === 'new' ? null : templateEditor}
          onClose={() => setTemplateEditor(null)}
          onSaved={() => {
            setTemplateEditor(null);
            setNotice(
              'Meal template saved locally. No diary entries were added.',
            );
          }}
          restoreFocus={restoreFocus}
        />
      )}
      <Dialog
        open={remove !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setRemove(null);
        }}
      >
        <DialogContent onCloseAutoFocus={restoreFocus}>
          <DialogTitle>
            {remove?.kind === 'recipe'
              ? 'Delete this recipe?'
              : 'Delete this meal template?'}
          </DialogTitle>
          <DialogDescription>
            {remove?.value.name}. This removes the library item
            {remove?.kind === 'recipe' ? ' and its saved recipe versions' : ''}.
            Existing diary entries and snapshots already stored in templates
            remain unchanged.
          </DialogDescription>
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
              onClick={() => setRemove(null)}
            >
              Keep library item
            </Button>
            <Button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (!remove) return;
                setBusy(true);
                setError('');
                try {
                  if (remove.kind === 'recipe')
                    await deleteRecipe(remove.value);
                  else await deleteMealTemplate(remove.value);
                  setNotice(
                    remove.kind === 'recipe'
                      ? 'Recipe deleted. Diary and template snapshots preserved.'
                      : 'Meal template deleted. Diary snapshots preserved.',
                  );
                  setRemove(null);
                } catch (failure) {
                  setError(
                    failure instanceof Error
                      ? failure.message
                      : 'Library deletion failed. Previous data is preserved.',
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              Confirm library delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
