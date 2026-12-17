import { ArrowRight, Database, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from './ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog';

export function AddFoodButton({
  meal,
  compact = false,
  mobile = false,
}: {
  meal?: string;
  compact?: boolean;
  mobile?: boolean;
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant={compact ? 'ghost' : 'default'}
          size={compact ? 'icon' : 'default'}
          className={mobile ? 'mobile-add' : ''}
          aria-label={meal ? `Add food to ${meal.toLowerCase()}` : 'Add food'}
        >
          <Plus size={18} aria-hidden="true" />
          {!compact && <span>Add food</span>}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <span className="feature-icon">
          <Database size={25} aria-hidden="true" />
        </span>
        <DialogTitle>Explore foods before logging.</DialogTitle>
        <DialogDescription>
          {meal ? `Adding to ${meal.toLowerCase()} ` : 'Adding food '}will be
          available with diary logging in Phase 3. You can already install
          verified USDA packs, search local foods, preview portions, and save
          custom foods. No diary entries will be created in this phase.
        </DialogDescription>
        <p className="field-hint">
          Food data stays local. No internet food lookup, API key, or account is
          needed after setup.
        </p>
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="outline">Back to my day</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button asChild>
              <Link to="/search">
                Explore food catalog <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
