import {
  ArrowRight,
  Check,
  ChevronDown,
  Coffee,
  Cookie,
  Flame,
  Leaf,
  Moon,
  Salad,
  ShieldCheck,
  Sparkles,
  Sprout,
  Sun,
  Wheat,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { usePreferences } from '@/app/preferences-context';
import { AddFoodButton } from '@/components/add-food';
import { BotanicalArt } from '@/components/brand';
import { DateSelector } from '@/components/date-selector';
import { Button } from '@/components/ui/button';
import { formatDate, localDate } from '@/domain/dates';

const meals = [
  { name: 'Breakfast', hint: 'A gentle start', icon: Coffee, tone: 'amber' },
  { name: 'Lunch', hint: 'A midday pause', icon: Sun, tone: 'green' },
  { name: 'Dinner', hint: 'Time to wind down', icon: Moon, tone: 'purple' },
  {
    name: 'Snacks',
    hint: 'The little in-betweens',
    icon: Cookie,
    tone: 'rose',
  },
];

export function MealSections() {
  return (
    <div className="meal-list">
      {meals.map(({ name, hint, icon: Icon, tone }) => (
        <div className="meal-row" key={name}>
          <details>
            <summary>
              <span className={`meal-icon ${tone}`}>
                <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <span className="meal-name">
                <strong>{name}</strong>
                <small>{hint}</small>
              </span>
              <span className="meal-status">Not logged</span>
              <ChevronDown
                className="disclosure-icon"
                size={16}
                aria-hidden="true"
              />
            </summary>
            <div className="meal-empty">
              <p>No foods recorded for this meal.</p>
              <p>
                Food logging follows local catalog setup. An empty meal does not
                mean zero intake.
              </p>
            </div>
          </details>
          <AddFoodButton meal={name} compact />
        </div>
      ))}
    </div>
  );
}

function NutrientCard({
  name,
  icon: Icon,
  tone,
  target,
}: {
  name: string;
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
  tone: string;
  target: number | null;
}) {
  return (
    <section className={`card nutrient-card ${tone}`}>
      <div className="nutrient-top">
        <span>{name}</span>
        <Icon size={17} aria-hidden={true} />
      </div>
      <div className="nutrient-value">
        <span aria-label="No recorded intake">—</span>
        <small>g</small>
      </div>
      <div className="nutrient-caption">
        {target === null
          ? 'No intake recorded'
          : `Selected target · ${target} g`}
      </div>
      <div className="nutrient-baseline" aria-hidden="true" />
      <p className="sr-only">{name}: no recorded intake. This is not zero.</p>
    </section>
  );
}

export function TodayPage({
  date,
  setDate,
}: {
  date: string;
  setDate: (date: string) => void;
}) {
  const { preferences } = usePreferences();
  const sameDay = date === localDate();
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">A LITTLE AWARENESS, EVERY DAY</span>
          <h1>
            {sameDay ? 'Today' : 'Your day'}
            <span className="heading-dot">.</span>
          </h1>
          <p>
            {formatDate(date, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </p>
        </div>
        <DateSelector date={date} onChange={setDate} />
      </div>
      <section className="day-hero">
        <div className="hero-copy">
          <span className="hero-label">
            <Sprout size={16} aria-hidden="true" /> GOOD FOOD. A LITTLE
            PERSPECTIVE.
          </span>
          <h2>
            Nourishment,
            <br />
            without the noise.
          </h2>
          <p>
            A space to notice what you eat, understand your nutrition, and find
            your own balance.
          </p>
          <div className="hero-actions">
            <AddFoodButton />
            <span className="hero-footnote">One meal at a time.</span>
          </div>
        </div>
        <BotanicalArt />
      </section>
      <div className="section-heading">
        <h2>Your daily overview</h2>
        <span className="status-tag">
          <span className="status-dot" />
          Unlogged day
        </span>
      </div>
      {preferences.showCalories && (
        <section className="card energy-card">
          <span className="meal-icon amber">
            <Flame size={21} aria-hidden="true" />
          </span>
          <div>
            <h3>Calories</h3>
            <p>
              <strong>—</strong> kcal{' '}
              <span>
                · No intake recorded
                {preferences.targetsEnabled &&
                preferences.targets.energy !== null
                  ? ` · Selected target ${preferences.targets.energy} kcal`
                  : ''}
              </span>
            </p>
          </div>
          <Button asChild variant="ghost" size="small">
            <Link to="/settings">Display settings</Link>
          </Button>
        </section>
      )}
      <div className="nutrient-grid">
        <NutrientCard
          name="Protein"
          icon={Salad}
          tone="green"
          target={
            preferences.targetsEnabled ? preferences.targets.protein : null
          }
        />
        <NutrientCard
          name="Carbs"
          icon={Wheat}
          tone="amber"
          target={preferences.targetsEnabled ? preferences.targets.carbs : null}
        />
        <NutrientCard
          name="Fat"
          icon={Sun}
          tone="purple"
          target={preferences.targetsEnabled ? preferences.targets.fat : null}
        />
        <NutrientCard
          name="Fiber"
          icon={Leaf}
          tone="rose"
          target={preferences.targetsEnabled ? preferences.targets.fiber : null}
        />
      </div>
      <p className="overview-note">
        A blank page, not zero intake. Your totals will appear when food logging
        is available.
      </p>
      <div className="dashboard-columns">
        <div className="stack">
          <section className="card meals-card">
            <div className="card-heading">
              <div>
                <h2>Your meals</h2>
                <p>Room for every part of your day.</p>
              </div>
              <Button asChild variant="ghost" size="small">
                <Link to="/diary">
                  Open diary <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </Button>
            </div>
            <MealSections />
          </section>
          <section className="card recents-card">
            <div className="card-heading">
              <h2>Recently enjoyed</h2>
              <Coffee size={18} aria-hidden="true" />
            </div>
            <div className="inline-empty">
              <span className="empty-outline">
                <UtensilMotif />
              </span>
              <div>
                <h3>A little familiarity, soon.</h3>
                <p>Foods you log will find a home here for an easy return.</p>
              </div>
            </div>
          </section>
        </div>
        <aside className="stack">
          <section className="card journey-card">
            <div className="card-heading">
              <h2>A thoughtful start</h2>
              <span className="tiny-leaf">
                <Sprout size={20} aria-hidden="true" />
              </span>
            </div>
            <ol className="journey-list">
              <li>
                <span className="step-marker complete">
                  <Check size={13} aria-hidden="true" />
                </span>
                <div>
                  <strong>Your space is ready</strong>
                  <p>Private, on this computer.</p>
                </div>
              </li>
              <li>
                <span className="step-marker">2</span>
                <div>
                  <strong>A few personal touches</strong>
                  <p>Your preferences, always optional.</p>
                  <Link className="text-link" to="/settings">
                    Make it yours <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              </li>
              <li>
                <span className="step-marker">3</span>
                <div>
                  <strong>Next, the real food data</strong>
                  <p>The verified local catalog is the next build phase.</p>
                  <Link className="text-link" to="/search">
                    About the catalog{' '}
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              </li>
            </ol>
          </section>
          <section className="insight-card">
            <span className="insight-kicker">
              <Sparkles size={16} aria-hidden="true" /> A LITTLE PERSPECTIVE
            </span>
            <h2>
              Patterns take time.
              <br />
              And that’s okay.
            </h2>
            <p>
              Your insights will grow from completed diary days, with clear
              context and no guesswork.
            </p>
            <Link className="text-link" to="/insights">
              How insights will work <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </section>
        </aside>
      </div>
      <footer className="content-footer">
        <ShieldCheck size={14} aria-hidden="true" />
        <span>On this device. At your pace.</span>
        <span className="footer-divider">·</span>
        <span>Built for awareness, not perfection.</span>
      </footer>
    </>
  );
}

function UtensilMotif() {
  return <Salad size={24} strokeWidth={1.4} aria-hidden="true" />;
}

export function DiaryPage({
  date,
  setDate,
}: {
  date: string;
  setDate: (date: string) => void;
}) {
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ONE MEAL AT A TIME</span>
          <h1>Diary</h1>
          <p>
            {formatDate(date, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </p>
        </div>
        <DateSelector date={date} onChange={setDate} />
      </div>
      <div className="notice">
        <Sprout size={20} aria-hidden="true" />
        <p>
          <strong>A little room for your day.</strong> Diary logging is not
          available in this build. A verified local food catalog comes next; no
          sample entries or totals are shown.
        </p>
      </div>
      <section className="card meals-card">
        <div className="card-heading">
          <div>
            <h2>Your meals</h2>
            <p>Selected day: {formatDate(date)} · Unlogged</p>
          </div>
          <AddFoodButton />
        </div>
        <MealSections />
      </section>
      <div className="diary-note">
        <Leaf size={20} aria-hidden="true" />
        <p>
          An unlogged day is not zero intake. There are no day-completion or
          copy controls until they can save real diary records.
        </p>
      </div>
    </>
  );
}
