import { lazy, Suspense, useState } from 'react';
import { Plus } from 'lucide-react';
import type { Food } from '@/data/models';
import { mealSchema } from '@/data/diary-models';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog';
import { DiaryEntryForm } from '@/features/diary-entry-form';
const Picker = lazy(() =>
  import('@/features/diary-food-picker').then((module) => ({
    default: module.DiaryFoodPicker,
  })),
);

export function AddFoodButton({
  meal,
  compact = false,
  mobile = false,
  food,
  initialGrams = 100,
  label,
}: {
  meal?: string;
  compact?: boolean;
  mobile?: boolean;
  food?: Food;
  initialGrams?: number;
  label?: string;
}) {
  const [open, setOpen] = useState(false),
    [selected, setSelected] = useState<Food | null>(null),
    [grams, setGrams] = useState(initialGrams);
  const target = mealSchema.safeParse(meal?.toLowerCase());
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (value) {
          setSelected(food ?? null);
          setGrams(initialGrams);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant={compact ? 'ghost' : 'default'}
          size={compact ? 'icon' : 'default'}
          className={mobile ? 'mobile-add' : ''}
          aria-label={
            label ?? (meal ? `Add food to ${meal.toLowerCase()}` : 'Add food')
          }
        >
          <Plus size={18} aria-hidden="true" />
          {!compact && <span>{label ?? 'Add food'}</span>}
        </Button>
      </DialogTrigger>
      <DialogContent className="diary-log-dialog">
        <DialogTitle>
          {selected ? `Log ${selected.name}` : 'Add food to your day'}
        </DialogTitle>
        <DialogDescription>
          {selected
            ? 'Choose the date, meal and measured portion, then confirm your entry.'
            : 'Choose a verified local food or one of your saved labels. Nothing is logged until you confirm.'}
        </DialogDescription>
        {selected ? (
          <>
            <DiaryEntryForm
              food={selected}
              meal={target.success ? target.data : 'breakfast'}
              initialGrams={grams}
              onSaved={() => setOpen(false)}
            />
            {!food && (
              <Button variant="ghost" onClick={() => setSelected(null)}>
                Choose another food
              </Button>
            )}
          </>
        ) : (
          <Suspense fallback={<p role="status">Opening local food search…</p>}>
            <Picker
              onPick={(next, amount) => {
                setSelected(next);
                setGrams(amount);
              }}
              onLeave={() => setOpen(false)}
            />
          </Suspense>
        )}
      </DialogContent>
    </Dialog>
  );
}
