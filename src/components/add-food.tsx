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
        <DialogTitle>A real food catalog comes first.</DialogTitle>
        <DialogDescription>
          {meal ? `Adding to ${meal.toLowerCase()} ` : 'Adding food '}will be
          available after local USDA catalog import and diary logging are
          implemented. This build includes the app shell and preferences, with
          no sample foods or nutrition estimates.
        </DialogDescription>
        <p className="field-hint">
          No internet food lookup, API key, or account will be needed after
          catalog setup.
        </p>
        <div className="dialog-actions">
          <DialogClose asChild>
            <Button variant="outline">Back to my day</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button asChild>
              <Link to="/search">
                View catalog status <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
