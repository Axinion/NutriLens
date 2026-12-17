import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useDiary } from '@/app/diary-context';
import { diaryRepository, rescaleEntry } from '@/data/diary-repository';
import type { DiaryEntry } from '@/data/diary-models';
import { meals } from '@/data/entry-values';
import type { Meal } from '@/data/entry-values';
import { isLocalDate, formatDate } from '@/domain/dates';

export function TemplateLogButton({
  entries,
  name,
  label = 'Log meal template',
}: {
  entries: DiaryEntry[];
  name: string;
  label?: string;
}) {
  const { date, setDate, run, busy } = useDiary();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button">{label}</Button>
      </DialogTrigger>
      <DialogContent className="diary-log-dialog">
        <DialogTitle>{label}</DialogTitle>
        <DialogDescription>
          {name}. Preview these saved food/recipe snapshots, then confirm the
          destination. This appends entries and never replaces existing intake.
        </DialogDescription>
        {open && (
          <TemplateLogForm
            entries={entries}
            initialDate={date}
            busy={busy}
            confirm={async (values, day, meal) => {
              if (
                await run(() =>
                  diaryRepository.copy(values, {
                    localDate: day,
                    ...(meal === 'preserve' ? {} : { meal }),
                  }),
                )
              ) {
                setDate(day);
                setOpen(false);
                return true;
              }
              return false;
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
function TemplateLogForm({
  entries,
  initialDate,
  busy,
  confirm,
}: {
  entries: DiaryEntry[];
  initialDate: string;
  busy: boolean;
  confirm: (
    entries: DiaryEntry[],
    day: string,
    meal: Meal | 'preserve',
  ) => Promise<boolean>;
}) {
  const [captured] = useState(() => structuredClone(entries)),
    [day, setDay] = useState(initialDate),
    [meal, setMeal] = useState<Meal | 'preserve'>('preserve'),
    [factor, setFactor] = useState('1'),
    [error, setError] = useState('');
  let scaled: DiaryEntry[] | null = null,
    previewError = '';
  try {
    if (
      !Number.isFinite(Number(factor)) ||
      Number(factor) <= 0 ||
      Number(factor) > 1000
    )
      throw new Error('Use a positive multiplier up to 1,000.');
    scaled = captured.map((entry) =>
      rescaleEntry(entry, {
        localDate: entry.localDate,
        meal: entry.meal,
        grams: entry.grams * Number(factor),
        portionSnapshot: entry.portionSnapshot
          ? {
              ...entry.portionSnapshot,
              quantity: entry.portionSnapshot.quantity * Number(factor),
            }
          : null,
      }),
    );
  } catch {
    previewError =
      'Check the multiplier. Every resulting item must have a positive portion up to 100,000 g.';
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (scaled && isLocalDate(day) && !(await confirm(scaled, day, meal)))
      setError(
        'Meal was not logged. Check the diary notice; previous records are preserved.',
      );
  }
  return (
    <form onSubmit={submit} className="stack">
      <div className="form-grid">
        <label className="field">
          <span>Meal log date</span>
          <input
            aria-label="Meal log date"
            type="date"
            required
            min="1900-01-01"
            max="2100-12-31"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Meal log group</span>
          <select
            aria-label="Meal log group"
            value={meal}
            onChange={(e) => setMeal(e.target.value as Meal | 'preserve')}
          >
            <option value="preserve">Keep each saved meal group</option>
            {meals.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Meal portion multiplier</span>
          <input
            aria-label="Meal portion multiplier"
            type="number"
            required
            min="0.001"
            max="1000"
            step="any"
            value={factor}
            onChange={(e) => setFactor(e.target.value)}
          />
        </label>
      </div>
      <ul className="copy-preview">
        {scaled?.map((entry) => (
          <li key={entry.id}>
            {entry.displayNameSnapshot} ·{' '}
            {new Intl.NumberFormat('en-US', {
              maximumFractionDigits: 2,
            }).format(entry.grams)}{' '}
            g · {meal === 'preserve' ? entry.meal : meal}
          </li>
        ))}
      </ul>
      {previewError && (
        <p role="status" className="field-hint">
          {previewError}
        </p>
      )}
      <p className="field-hint">
        {isLocalDate(day)
          ? `Will append ${captured.length} entries on ${formatDate(day)}. Same-day logging may create duplicates. The destination reopens as partial.`
          : 'Choose a valid destination date.'}
      </p>
      {error && (
        <p role="alert" className="error-notice">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy || !scaled || !isLocalDate(day)}>
        {busy ? 'Saving…' : 'Confirm meal log'}
      </Button>
    </form>
  );
}
