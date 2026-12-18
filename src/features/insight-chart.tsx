import { useId } from 'react';
import type { InsightDay } from '@/domain/insights';
import { FULL_COVERAGE, goalBounds } from '@/domain/insights';
import type { NutrientId } from '@/data/models';
import { registry } from '@/data/models';
import { formatDate } from '@/domain/dates';

export function InsightChart({
  days,
  nutrient,
  showPartial,
  targetsEnabled,
}: {
  days: InsightDay[];
  nutrient: NutrientId;
  showPartial: boolean;
  targetsEnabled: boolean;
}) {
  const title = useId(),
    description = useId();
  const rows = days.map((day) => {
    const visible =
      day.status === 'complete' || (showPartial && day.status === 'partial');
    const goal =
      visible && targetsEnabled ? day.goal?.goals[nutrient] : undefined;
    return {
      day,
      amount: visible ? day.summary.known[nutrient] : null,
      bounds: goal ? goalBounds(goal) : null,
    };
  });
  const ceiling =
    Math.max(
      1,
      ...rows.flatMap((row) => [
        row.amount ?? 0,
        row.bounds?.lower ?? 0,
        row.bounds?.upper ?? 0,
      ]),
    ) * 1.1;
  const width = 720,
    left = 60,
    right = 15,
    top = 18,
    baseline = 190;
  const step = (width - left - right) / days.length;
  const y = (value: number) => baseline - (value / ceiling) * (baseline - top);
  const tick = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 1,
    notation: 'compact',
  });
  const spacing = Math.max(1, Math.ceil(days.length / 7));
  return (
    <div className="insight-chart">
      <div
        className="insight-plot"
        role="region"
        aria-label={`${registry[nutrient].label} chart; scroll for the full date range`}
        tabIndex={0}
      >
        <svg
          viewBox="0 0 720 230"
          role="img"
          aria-labelledby={`${title} ${description}`}
        >
          <title id={title}>{registry[nutrient].label} by diary day</title>
          <desc id={description}>
            Recorded amounts in {registry[nutrient].unit}. Gaps are unlogged,
            excluded or unknown, never zero intake. Solid bars are completed
            days, outlined bars are partial days, marked bars are known
            subtotals. Short dashed marks show that day’s selected target
            bounds. Exact values, coverage and comparisons follow in the Daily
            data table.
          </desc>
          {[0, 0.5, 1].map((fraction) => (
            <g key={fraction}>
              <line
                className="chart-grid"
                x1={left}
                x2={width - right}
                y1={y(ceiling * fraction)}
                y2={y(ceiling * fraction)}
              />
              <text
                className="chart-label"
                x={left - 8}
                y={y(ceiling * fraction) + 4}
                textAnchor="end"
              >
                {tick.format(ceiling * fraction)}
              </text>
            </g>
          ))}
          {rows.map(({ day, amount, bounds }, index) => {
            const x = left + step * (index + 0.5),
              barWidth = Math.max(1, Math.min(38, step * 0.6));
            const incomplete = day.summary.coverage[nutrient] < FULL_COVERAGE;
            return (
              <g key={day.date}>
                {amount !== null && (
                  <>
                    <rect
                      className={`chart-bar${day.status === 'partial' ? ' chart-bar-partial' : ''}${incomplete ? ' chart-bar-subtotal' : ''}`}
                      x={x - barWidth / 2}
                      y={amount === 0 ? baseline - 2 : y(amount)}
                      width={barWidth}
                      height={Math.max(2, baseline - y(amount))}
                      rx={Math.min(4, barWidth / 4)}
                    />
                    {incomplete && (
                      <line
                        className="chart-subtotal-mark"
                        x1={x - barWidth / 2}
                        x2={x + barWidth / 2}
                        y1={y(amount) + 4}
                        y2={y(amount) + 4}
                      />
                    )}
                  </>
                )}
                {bounds &&
                  [bounds.lower, bounds.upper].map((value, position) =>
                    value === null ? null : (
                      <line
                        key={position}
                        className={`chart-target chart-target-${position}`}
                        x1={x - step * 0.38}
                        x2={x + step * 0.38}
                        y1={y(value)}
                        y2={y(value)}
                      />
                    ),
                  )}
                {((index % spacing === 0 &&
                  index < days.length - Math.max(1, Math.floor(spacing / 2))) ||
                  index === days.length - 1) && (
                  <text
                    className="chart-label"
                    x={x}
                    y={215}
                    textAnchor="middle"
                  >
                    {formatDate(day.date, { month: 'short', day: 'numeric' })}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="chart-legend">
        <span>● Completed</span>
        <span>▯ Partial (when shown)</span>
        <span>▰ Known subtotal</span>
        {targetsEnabled && <span>┄ Selected lower / upper bounds</span>}
      </div>
    </div>
  );
}
