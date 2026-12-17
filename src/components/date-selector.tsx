import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatDate, isLocalDate, localDate, moveDate } from '@/domain/dates';
import { Button } from './ui/button';

export function DateSelector({
  date,
  onChange,
}: {
  date: string;
  onChange: (date: string) => void;
}) {
  return (
    <div className="date-selector" aria-label="Diary date navigation">
      <div className="date-controls">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Previous day"
          disabled={date === '1900-01-01'}
          onClick={() => onChange(moveDate(date, -1))}
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </Button>
        <label className="date-label">
          <CalendarDays size={16} aria-hidden="true" />
          <span className="date-formatted">
            {formatDate(date, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </span>
          <span className="sr-only">Choose diary date</span>
          <input
            aria-label="Choose diary date"
            type="date"
            min="1900-01-01"
            max="2100-12-31"
            value={date}
            onChange={(e) => {
              if (isLocalDate(e.target.value)) onChange(e.target.value);
            }}
          />
        </label>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next day"
          disabled={date === '2100-12-31'}
          onClick={() => onChange(moveDate(date, 1))}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </Button>
      </div>
      <Button
        variant="outline"
        size="small"
        onClick={() => onChange(localDate())}
      >
        Today
      </Button>
    </div>
  );
}
