import {
  ArrowRight,
  BookOpen,
  ChartNoAxesCombined,
  Database,
  Leaf,
  Search,
  ShieldCheck,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

const features = {
  search: {
    title: 'Food Search',
    subtitle: 'Good information starts at the source.',
    icon: Search,
    label: 'VERIFIED FOODS, KEPT LOCAL',
    heading: 'A local food catalog comes first.',
    description:
      'Food search becomes available after verified USDA food packs and local import are implemented. No food catalog is installed in this build.',
    items: [
      [
        'Real sources',
        'USDA records will include their source, release, preparation, and known portions.',
      ],
      [
        'Clear nutrition',
        'Unknown values will stay unavailable. They will never quietly become zero.',
      ],
      [
        'Local by default',
        'After setup, search will use files stored on this device. No live API or account.',
      ],
    ],
  },
  insights: {
    title: 'Insights',
    subtitle: 'Patterns with context. Numbers with meaning.',
    icon: ChartNoAxesCombined,
    label: 'A LITTLE PERSPECTIVE',
    heading: 'Your patterns need a real diary.',
    description:
      'Daily and weekly insights follow food data and diary logging. No charts or averages are shown without recorded intake.',
    items: [
      [
        'Your days count',
        'Only days you mark complete will enter the default weekly average.',
      ],
      [
        'Context matters',
        'Coverage, missing nutrients, and the number of included days will stay visible.',
      ],
      [
        'Your targets',
        'Optional targets will reflect the goals you selected for each day.',
      ],
    ],
  },
  coach: {
    title: 'Coach',
    subtitle: 'Practical ideas, with the reasoning included.',
    icon: Sparkles,
    label: 'THOUGHTFUL, TRANSPARENT GUIDANCE',
    heading: 'Recommendations begin with evidence.',
    description:
      'The coach arrives after verified food data, diary logging, and insight checks. It will use deterministic calculations before optional Grok explanations.',
    items: [
      [
        'Explain every suggestion',
        'See the portion, nutrient differences, goal addressed, and tradeoffs.',
      ],
      [
        'Respect your choices',
        'Future filters will use evidence for dietary preferences and exclusions. They cannot establish allergy safety.',
      ],
      [
        'You stay in control',
        'Suggestions will never change your diary without your confirmation.',
      ],
    ],
  },
  recipes: {
    title: 'Recipes',
    subtitle: 'For the food you make your own.',
    icon: BookOpen,
    label: 'HOMEMADE, WITH CARE',
    heading: 'Your kitchen. Your actual ingredients.',
    description:
      'Recipe creation follows the local catalog and diary. Nutrition will use measured ingredient amounts and final cooked yield, rather than invented dish averages.',
    items: [
      [
        'Measured ingredients',
        'Build from real foods and quantities, including regional and homemade meals.',
      ],
      [
        'Actual cooked yield',
        'Serving calculations will account for the final weight of your recipe.',
      ],
      [
        'A history that stays true',
        'Editing a recipe will create a revision and preserve earlier diary entries.',
      ],
    ],
  },
} as const;

export type FeatureName = keyof typeof features;

export function AvailabilityPage({ feature }: { feature: FeatureName }) {
  const data = features[feature];
  const Icon = data.icon;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">{data.label}</span>
          <h1>{data.title}</h1>
          <p>{data.subtitle}</p>
        </div>
        <span className="status-tag">Not available in this build</span>
      </div>
      <section className="card availability-hero">
        <span className="availability-icon">
          <Icon size={34} strokeWidth={1.5} aria-hidden="true" />
        </span>
        <h2>{data.heading}</h2>
        <p>{data.description}</p>
        <Button variant="outline" asChild>
          <Link to="/settings">
            View settings & catalog status{' '}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Button>
      </section>
      <div className="principle-grid">
        {data.items.map(([title, description], index) => {
          const ItemIcon = [Database, ShieldCheck, Leaf][index] ?? Utensils;
          return (
            <section className="card principle-card" key={title}>
              <ItemIcon size={21} aria-hidden="true" />
              <h2>{title}</h2>
              <p>{description}</p>
            </section>
          );
        })}
      </div>
    </>
  );
}
