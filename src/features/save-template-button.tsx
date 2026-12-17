import { lazy, Suspense, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useDiary } from '@/app/diary-context';
import type { DiaryEntry } from '@/data/diary-models';
const Editor = lazy(() =>
  import('./template-editor').then((module) => ({
    default: module.TemplateEditorDialog,
  })),
);
export function SaveTemplateButton({
  entries,
  label,
}: {
  entries: DiaryEntry[];
  label: string;
}) {
  const [captured, setCaptured] = useState<DiaryEntry[] | null>(null),
    trigger = useRef<HTMLButtonElement>(null),
    { report } = useDiary();
  return (
    <>
      <Button
        ref={trigger}
        type="button"
        variant="ghost"
        size="small"
        disabled={!entries.length}
        onClick={() => setCaptured(structuredClone(entries))}
      >
        {label}
      </Button>
      {captured && (
        <Suspense fallback={<p role="status">Opening meal template editor…</p>}>
          <Editor
            source={null}
            initialEntries={captured}
            onClose={() => setCaptured(null)}
            onSaved={() => {
              setCaptured(null);
              report(
                'Meal template saved locally. No diary entries were added.',
              );
            }}
            restoreFocus={(event) => {
              event.preventDefault();
              if (trigger.current?.isConnected) trigger.current.focus();
              else document.getElementById('main-content')?.focus();
            }}
          />
        </Suspense>
      )}
    </>
  );
}
