import type { Recommendation } from '@/domain/recommendations';
import type { GoalProfile } from '@/data/diary-models';
import { registry } from '@/data/models';
import { displayNutrient } from '@/domain/nutrients';
import { goalCaption } from '@/domain/diary';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export function RecommendationFacts({
  item,
  goal,
}: {
  item: Recommendation;
  goal: GoalProfile | null;
}) {
  return (
    <>
      <p className="coach-portion">
        {new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(
          item.portion.quantity,
        )}{' '}
        × {item.portion.label} · {displayNutrient('1003', item.portion.grams)}
      </p>
      <p className="field-hint">
        Portion source: {item.portion.source}. Preparation:{' '}
        {item.food.preparation.join(', ') || 'not specified'}. Quantities refer
        to that source state; no dry-to-cooked conversion is assumed.{' '}
        {item.source
          ? `Compared with ${item.source.food.name}, ${displayNutrient('1003', item.source.grams)}. Category and preparation match; verify it serves the same meal purpose.`
          : 'A documented, measured or previously logged portion; not a prescribed serving.'}
      </p>
      {item.mode === 'compare' && (
        <p className="coach-context-note">
          Hypothetical comparison: recorded day + source portion → recorded day
          + alternative. Neither preview portion is recorded by this comparison.
        </p>
      )}
      <div
        className="coach-table-wrap"
        role="region"
        aria-label={`Nutrient comparison for ${item.food.name}`}
        tabIndex={0}
      >
        <table className="coach-table">
          <caption>
            Same known fields · unrounded calculations, rounded display
          </caption>
          <thead>
            <tr>
              <th scope="col">Nutrient / selected bound</th>
              <th scope="col">Portion change</th>
              <th scope="col">Day before → after</th>
            </tr>
          </thead>
          <tbody>
            {item.differences.map((difference) => (
              <tr key={difference.id}>
                <th scope="row">
                  {registry[difference.id].label}
                  <small>
                    {goal?.goals[difference.id]
                      ? goalCaption(
                          goal.goals[difference.id]!,
                          registry[difference.id].unit,
                        )
                      : ''}
                  </small>
                </th>
                <td>
                  {displayNutrient(difference.id, difference.baseline)} →{' '}
                  {displayNutrient(difference.id, difference.candidate)}
                  <small>
                    Difference {difference.difference > 0 ? '+' : ''}
                    {displayNutrient(difference.id, difference.difference)}
                  </small>
                </td>
                <td>
                  {displayNutrient(difference.id, difference.before)} →{' '}
                  {displayNutrient(difference.id, difference.after)}
                  <small>
                    {difference.upperWorsening > 0
                      ? 'Uses more of your selected upper-bound allowance; penalized.'
                      : difference.objective &&
                          difference.distanceAfter < difference.distanceBefore
                        ? 'Closer to your selected bound.'
                        : 'No credited improvement for this field.'}
                  </small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="field-hint">
        Required nutrient fields are known for the logged baseline, source and
        candidate. Other nutrients may be unknown. Coverage is a data heuristic,
        not clinical confidence. Diet evidence: {item.evidence.diet}. Allergen
        declarations:{' '}
        {item.evidence.allergensKnown ? 'reviewed by you' : 'unknown'}.
        Ingredient evidence:{' '}
        {item.evidence.ingredientsKnown ? 'reviewed by you' : 'unknown'}.
        {item.evidenceSource ? ` Review source: ${item.evidenceSource}.` : ''}{' '}
        Check actual labels and cross-contact independently.
      </p>
      <details className="coach-explanation">
        <summary>Why this ranks here</summary>
        <p>
          Weighted normalized goal-distance improvement, capped at each
          remaining goal distance and one normalized credit per nutrient, minus
          upper-bound allowance increases. Familiarity and variety only reorder
          options that already improve selected goals.
        </p>
        <dl>
          <dt>Algorithm</dt>
          <dd>{item.version}</dd>
          {Object.entries(item.terms).map(([key, value]) => (
            <div className="score-pair" key={key}>
              <dt>{key}</dt>
              <dd>{value.toFixed(4)}</dd>
            </div>
          ))}
          <dt>Final comparison score</dt>
          <dd>{item.score.toFixed(4)} · a ranking value, not a health score</dd>
        </dl>
        <p>
          Source:{' '}
          {item.food.provider === 'usda'
            ? `USDA ${item.food.dataset}`
            : 'User-entered label'}{' '}
          · {item.food.id} · release {item.food.release}. No price, availability
          or clinical suitability is inferred. Energy is not optimized.
        </p>
      </details>
    </>
  );
}
export function RecommendationCard({
  item,
  goal,
  helpful,
  busy,
  onPreview,
  onFeedback,
}: {
  item: Recommendation;
  goal: GoalProfile | null;
  helpful: boolean;
  busy: boolean;
  onPreview: () => void;
  onFeedback: (value: 'helpful' | 'dismissed') => void;
}) {
  return (
    <article className="card recommendation-card" aria-label={item.food.name}>
      <div className="coach-card-heading">
        <div>
          <span className="eyebrow">
            {item.mode === 'addition'
              ? 'ADDITION · PLANNING OPTION'
              : 'COMPARABLE PORTION · ALTERNATIVE'}
          </span>
          <h3>{item.food.name}</h3>
        </div>
        <span className="status-tag">Deterministic</span>
      </div>
      <RecommendationFacts item={item} goal={goal} />
      <div className="coach-card-actions">
        {item.mode !== 'compare' && (
          <Button onClick={onPreview} disabled={busy}>
            {item.mode === 'swap'
              ? 'Preview diary swap'
              : 'Preview diary addition'}
          </Button>
        )}
        <Button variant="outline" asChild>
          <Link to={`/search?food=${encodeURIComponent(item.food.id)}`}>
            View food details
          </Link>
        </Button>
        <Button
          variant="ghost"
          aria-pressed={helpful}
          onClick={() => onFeedback('helpful')}
          disabled={busy}
        >
          {helpful ? 'Marked helpful' : 'Helpful'}
        </Button>
        <Button
          variant="ghost"
          onClick={() => onFeedback('dismissed')}
          disabled={busy}
        >
          Dismiss for this day
        </Button>
      </div>
    </article>
  );
}
