import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  lstatSync,
  openSync,
  fsyncSync,
  closeSync,
} from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { GROK, grokUsageSchema } from '../src/domain/grok-contract.ts';

const ledgerSchema = grokUsageSchema
  .extend({
    version: z.literal(1),
    timestamps: z.array(z.number().int().nonnegative()).max(GROK.dailyRequests),
    minuteTimestamps: z
      .array(z.number().int().nonnegative())
      .max(GROK.minuteRequests),
  })
  .strict()
  .refine(
    (value) =>
      value.attempts === value.timestamps.length &&
      Math.abs(value.reservedUsd - value.attempts * GROK.reserveUsd) < 1e-9,
  );
export class BudgetError extends Error {
  constructor(
    public code: 'budget-unavailable' | 'daily-limit' | 'rate-limit',
  ) {
    super(code);
  }
}
export class GrokBudget {
  constructor(private directory: string) {}
  private read(now: number) {
    const day = new Date(now).toISOString().slice(0, 10);
    let current;
    try {
      const path = join(this.directory, 'grok-budget.json');
      const stat = lstatSync(path);
      if (
        !stat.isFile() ||
        stat.isSymbolicLink() ||
        stat.size > 4096 ||
        (stat.mode & 0o077) !== 0
      )
        throw new Error('Unsafe ledger');
      current = ledgerSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
    } catch (error) {
      if (!(
        error instanceof Error &&
        'code' in error &&
        error.code === 'ENOENT'
      ))
        throw new BudgetError('budget-unavailable');
    }
    if (current && current.day > day)
      throw new BudgetError('budget-unavailable');
    return current?.day === day
      ? current
      : {
          version: 1 as const,
          day,
          attempts: 0,
          reservedUsd: 0,
          timestamps: [] as number[],
          // Keep the rolling minute across a UTC daily-counter rollover.
          minuteTimestamps: current?.minuteTimestamps ?? [],
        };
  }
  usage(now = Date.now()) {
    const { day, attempts, reservedUsd } = this.read(now);
    return { day, attempts, reservedUsd };
  }
  reserve(now = Date.now()) {
    let locked = false;
    const lock = join(this.directory, 'grok-budget.lock');
    let temporary: string | undefined;
    try {
      mkdirSync(this.directory, { recursive: true, mode: 0o700 });
      const stat = lstatSync(this.directory);
      if (
        !stat.isDirectory() ||
        stat.isSymbolicLink() ||
        (stat.mode & 0o077) !== 0
      )
        throw new Error('Unsafe directory');
      const fd = openSync(lock, 'wx', 0o600);
      closeSync(fd);
      locked = true;
      const current = this.read(now);
      if (
        current.attempts >= GROK.dailyRequests ||
        current.reservedUsd + GROK.reserveUsd > GROK.dailyUsd
      )
        throw new BudgetError('daily-limit');
      if (
        current.minuteTimestamps.filter((stamp) => stamp > now - 60_000)
          .length >= GROK.minuteRequests ||
        [...current.timestamps, ...current.minuteTimestamps].some(
          (stamp) => stamp > now,
        )
      )
        throw new BudgetError('rate-limit');
      current.attempts++;
      current.reservedUsd = current.attempts * GROK.reserveUsd;
      current.timestamps.push(now);
      current.minuteTimestamps = current.minuteTimestamps.filter(
        (stamp) => stamp > now - 60_000,
      );
      current.minuteTimestamps.push(now);
      temporary = join(this.directory, `budget-${randomUUID()}.tmp`);
      writeFileSync(temporary, JSON.stringify(current), {
        mode: 0o600,
        flag: 'wx',
      });
      const file = openSync(temporary, 'r');
      try {
        fsyncSync(file);
      } finally {
        closeSync(file);
      }
      renameSync(temporary, join(this.directory, 'grok-budget.json'));
      temporary = undefined;
      const dir = openSync(this.directory, 'r');
      try {
        fsyncSync(dir);
      } finally {
        closeSync(dir);
      }
      return this.usage(now);
    } catch (error) {
      if (error instanceof BudgetError) throw error;
      throw new BudgetError('budget-unavailable');
    } finally {
      if (temporary) {
        try {
          unlinkSync(temporary);
        } catch {
          /* No payload or key in temporary metadata. */
        }
      }
      if (locked) {
        try {
          unlinkSync(lock);
        } catch {
          /* An orphaned lock fails closed on the next reservation. */
        }
      }
    }
  }
}
