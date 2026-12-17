import { ArrowRight, LockKeyhole, Sprout } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePreferences } from '@/app/preferences-context';
import { BotanicalArt } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { PreferencesForm } from './preferences-form';

export function OnboardingPage() {
  const { preferences, update } = usePreferences();
  const navigate = useNavigate();
  return (
    <div className="welcome-page">
      <section className="welcome-hero">
        <div>
          <span className="eyebrow">
            <Sprout size={16} aria-hidden="true" /> A LITTLE MORE AWARENESS
          </span>
          <h1>
            Welcome to your
            <br />
            own little food space.
          </h1>
          <p>
            Notice what nourishes you. Build a diary at your pace, with your
            choices and your privacy at the center.
          </p>
          <span className="privacy-line">
            <LockKeyhole size={14} aria-hidden="true" />
            No account. No subscriptions. Just you.
          </span>
        </div>
        <BotanicalArt />
      </section>
      <div className="welcome-details">
        <div className="card">
          <PreferencesForm onboarding onComplete={() => void navigate('/')} />
        </div>
        <aside className="stack">
          <section className="card info-card">
            <h2>Start with a blank page</h2>
            <p>
              Every preference is optional. Skip setup now and return to
              Settings whenever you like.
            </p>
            <Button
              variant="outline"
              onClick={async () => {
                await update({ ...preferences, onboarded: true });
                void navigate('/');
              }}
            >
              Skip for now <ArrowRight size={16} aria-hidden="true" />
            </Button>
          </section>
          <section className="note-card">
            <h2>A foundation, thoughtfully built</h2>
            <p>
              This release includes local preferences, verified USDA food search
              and custom label foods. Diary logging comes next. There are no
              sample meals or invented nutrition numbers.
            </p>
            <p>
              For adult general wellness. NutriLens does not diagnose conditions
              or determine allergy safety.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
