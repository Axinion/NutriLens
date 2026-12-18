import { useEffect, useRef, useState } from 'react';
import { Sparkles, ShieldCheck } from 'lucide-react';
import type { Recommendation } from '@/domain/recommendations';
import type { GoalProfile } from '@/data/diary-models';
import {
  explanationContext,
  explanationOptions,
  summaryOptions,
} from '@/domain/coach-explanation';
import {
  GROK,
  inputTokenReservation,
  providerRequest,
  type GrokContext,
  type GrokResult,
} from '@/domain/grok-contract';
import { fallbackMessage, grokExplain, grokStatus } from '@/lib/grok-client';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

export function GrokExplanation({
  items,
  goal,
}: {
  items: Recommendation[];
  goal: GoalProfile | null;
}) {
  const [open, setOpen] = useState(false),
    [selected, setSelected] = useState<string[]>([]),
    [includeSummary, setIncludeSummary] = useState(false),
    [consent, setConsent] = useState(false),
    [status, setStatus] = useState<Awaited<
      ReturnType<typeof grokStatus>
    > | null>(null),
    [checking, setChecking] = useState(false),
    [sending, setSending] = useState(false),
    [message, setMessage] = useState(''),
    [result, setResult] = useState<{
      context: GrokContext;
      value: GrokResult;
    } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const resultTitle = useRef<HTMLHeadingElement>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (result) resultTitle.current?.focus();
  }, [result]);
  const options = explanationOptions(items),
    summaries = summaryOptions(items, goal);
  let context: GrokContext | null = null;
  try {
    context = explanationContext(
      items[0]?.mode ?? 'addition',
      options.filter((item) => selected.includes(item.ref)),
      includeSummary ? summaries : [],
    );
  } catch {
    /* Empty/oversized selections cannot be sent. */
  }
  const eligible =
    context && inputTokenReservation(context) <= GROK.inputTokenLimit;
  function close() {
    active.current?.abort();
    active.current = null;
    setOpen(false);
    setConsent(false);
    setSelected([]);
    setIncludeSummary(false);
    setResult(null);
    setStatus(null);
    setSending(false);
    setChecking(false);
    setMessage('');
  }
  async function review() {
    setOpen(true);
    setChecking(true);
    setMessage('');
    const controller = new AbortController();
    active.current = controller;
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const next = await grokStatus(controller.signal);
      if (active.current !== controller || controller.signal.aborted) return;
      setStatus(next);
      if (!next.available) setMessage(fallbackMessage(next.reason));
    } catch {
      if (active.current === controller)
        setMessage(
          'The local adapter could not be reached. Deterministic explanations remain available. See setup details below.',
        );
    } finally {
      clearTimeout(timeout);
      if (active.current === controller) setChecking(false);
    }
  }
  async function send() {
    if (!context || !eligible || !consent || !status?.available || sending)
      return;
    const approved = structuredClone(context);
    setSending(true);
    setResult(null);
    setMessage('');
    const controller = new AbortController();
    active.current = controller;
    const timeout = setTimeout(() => controller.abort(), GROK.timeoutMs + 3000);
    try {
      const value = await grokExplain(
        approved,
        status.token,
        controller.signal,
      );
      if (active.current === controller && !controller.signal.aborted)
        setResult({ context: approved, value });
    } catch (error) {
      if (active.current === controller)
        setMessage(
          fallbackMessage(
            controller.signal.aborted
              ? 'timeout'
              : error instanceof Error
                ? error.message
                : 'provider-error',
          ),
        );
    } finally {
      clearTimeout(timeout);
      if (active.current === controller) {
        setSending(false);
        setConsent(false);
        setStatus(null);
      }
    }
  }
  return (
    <section
      className="card grok-panel"
      aria-label="Optional Grok explanations"
    >
      <div className="coach-card-heading">
        <div>
          <span className="eyebrow">LOCAL FACTS FIRST</span>
          <h2>A little more context</h2>
        </div>
        <ShieldCheck size={22} aria-hidden="true" />
      </div>
      <p>
        Your coach uses deterministic explanations. If you choose, Grok can
        highlight a few existing facts from selected USDA comparisons. Nutrition
        and ranking stay local.
      </p>
      <p className="field-hint">
        Optional internet request · may incur API charges · no background
        uploads. No key is needed for the default coach.
      </p>
      <Button ref={trigger} variant="outline" onClick={() => void review()}>
        <Sparkles size={16} aria-hidden="true" />
        Review optional Grok request
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!value) close();
        }}
      >
        <DialogContent
          className="grok-dialog"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            title.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DialogTitle ref={title} tabIndex={-1}>
            Review an optional Grok request
          </DialogTitle>
          <DialogDescription>
            Select exactly what you want to share. These food comparisons and
            any selected target summary leave this device for xAI / SpaceXSI
            processing. Requests may cost money.
          </DialogDescription>
          <p className="field-hint">
            Model: {GROK.model} · reviewed {GROK.review}. Published rates: $
            {GROK.inputUsdPerMillion}/million input tokens, $
            {GROK.outputUsdPerMillion}/million output tokens. Up to{' '}
            {GROK.outputTokenLimit} visible output tokens; reasoning is
            disabled. A failed or cancelled request may still be billed.
          </p>
          <div className="grok-budget">
            <strong>
              Local cost guard: ${GROK.reserveUsd.toFixed(3)} reserved per
              attempt
            </strong>
            <p>
              At most {GROK.dailyRequests} attempts per UTC day,{' '}
              {GROK.minuteRequests} per minute and one at a time. Daily
              reservation cap ${GROK.dailyUsd.toFixed(2)}. This is an estimate
              at reviewed prices, not an account billing cap. Configure a
              provider spending limit too.
            </p>
            {status?.usage && (
              <p>
                Today: {status.usage.attempts}{' '}
                {status.usage.attempts === 1 ? 'attempt' : 'attempts'} · $
                {status.usage.reservedUsd.toFixed(3)} reserved (
                {status.usage.day} UTC).
              </p>
            )}
          </div>
          {checking && <p role="status">Checking the local adapter only…</p>}
          {message && (
            <p className="info-notice" role="status">
              {message}
            </p>
          )}
          {!result && (
            <>
              <fieldset className="grok-options" disabled={sending}>
                <legend>Choose USDA comparisons to share</legend>
                <p className="field-hint">
                  Each includes its food name, USDA ID/release, measured grams,
                  computed nutrient changes and recorded-day comparisons shown
                  below. Custom foods, notes, dates, raw entries, allergy
                  reviews and full history are excluded.
                </p>
                {options.length === 0 && (
                  <p>
                    No verified USDA recommendation is available for this view.
                    Continue with local coaching.
                  </p>
                )}
                {options.map((item) => (
                  <label className="check-field" key={item.ref}>
                    <input
                      type="checkbox"
                      checked={selected.includes(item.ref)}
                      onChange={(event) => {
                        setSelected(
                          event.target.checked
                            ? [...selected, item.ref]
                            : selected.filter((ref) => ref !== item.ref),
                        );
                        setConsent(false);
                      }}
                    />
                    <span>{item.name}</span>
                  </label>
                ))}
                {summaries.length > 0 && (
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={includeSummary}
                      onChange={(event) => {
                        setIncludeSummary(event.target.checked);
                        setConsent(false);
                      }}
                    />
                    <span>
                      Also share selected nutrient targets and recorded baseline
                      summary
                    </span>
                  </label>
                )}
              </fieldset>
              {context && (
                <section
                  className="grok-preview"
                  aria-label="Approved outgoing context"
                >
                  <h3>Outgoing context preview</h3>
                  {context.candidates.map((item) => (
                    <div key={item.ref}>
                      <h4>{item.name}</h4>
                      <p className="field-hint">
                        USDA {item.sourceId} · release {item.release}
                      </p>
                      <ul>
                        {item.facts.map((fact) => (
                          <li key={fact.id}>{fact.text}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  {context.summary.length > 0 && (
                    <ul>
                      {context.summary.map((field) => (
                        <li key={field.nutrientId}>{field.text}</li>
                      ))}
                    </ul>
                  )}
                  <details>
                    <summary>
                      Exact provider request, including fixed instructions
                    </summary>
                    <pre>
                      {JSON.stringify(providerRequest(context), null, 2)}
                    </pre>
                  </details>
                  <p className="field-hint">
                    Conservative input reservation:{' '}
                    {inputTokenReservation(context).toLocaleString()} tokens
                    (byte estimate plus framing margin); hard local ceiling{' '}
                    {GROK.inputTokenLimit.toLocaleString()}. No tools, search or
                    conversation history. Server-side key is added only as an
                    authorization header.
                  </p>
                </section>
              )}
              {selected.length > 0 && !eligible && (
                <p role="alert">
                  This selection exceeds the context limit. Select fewer
                  comparisons.
                </p>
              )}
              <p className="field-hint">
                Provider storage is disabled for conversation retrieval; this
                does not guarantee zero retention. Published enterprise FAQ
                describes up to 30 days, with legal/safety exceptions and
                applicable account settings. Do not send sensitive medical
                information. Output can only select existing fact IDs;
                unsupported responses are discarded.
              </p>
              <label className="check-field">
                <input
                  type="checkbox"
                  checked={consent}
                  disabled={!eligible || sending || !status?.available}
                  onChange={(event) => setConsent(event.target.checked)}
                />
                <span>
                  I reviewed this preview and agree to send it to xAI, with
                  possible API charges.
                </span>
              </label>
              <div className="dialog-actions">
                <Button variant="outline" onClick={close}>
                  {sending
                    ? 'Cancel request and close'
                    : 'Keep local explanations'}
                </Button>
                <Button
                  disabled={
                    !eligible || !consent || !status?.available || sending
                  }
                  onClick={() => void send()}
                >
                  {sending
                    ? 'Requesting explanation…'
                    : 'Send this preview to Grok'}
                </Button>
              </div>
            </>
          )}
          {result && (
            <section
              className="grok-result"
              aria-label="Grok fact highlights"
              role="status"
            >
              <span className="status-tag">Fact focus selected by Grok</span>
              <h3 ref={resultTitle} tabIndex={-1}>
                Your verified comparisons
              </h3>
              {result.value.focus.explanations.map((explanation, index) => {
                const item = result.context.candidates[index]!;
                return (
                  <div key={item.ref}>
                    <h4>{item.name}</h4>
                    <ul>
                      {explanation.focusFactIds.map((id) => (
                        <li key={id}>
                          {item.facts.find((fact) => fact.id === id)!.text}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
              <p>
                All wording and numbers above come from local deterministic
                templates. Grok selected which facts to highlight; it did not
                rank foods or update your diary. Review the full comparisons and
                tradeoffs below.
              </p>
              <p className="field-hint">
                {result.value.model} · {result.value.usage.attempts}{' '}
                {result.value.usage.attempts === 1 ? 'attempt' : 'attempts'}{' '}
                today · ${result.value.usage.reservedUsd.toFixed(3)} reserved.
                {result.value.tokens
                  ? ` Reported tokens: ${result.value.tokens.input} input, ${result.value.tokens.output} output; estimated token cost $${((result.value.tokens.input * GROK.inputUsdPerMillion + result.value.tokens.output * GROK.outputUsdPerMillion) / 1e6).toFixed(6)} at reviewed rates.`
                  : ' Provider token usage unavailable; full reservation retained.'}
              </p>
              <Button onClick={close}>Return to local coach</Button>
            </section>
          )}
          <details className="grok-setup">
            <summary>Private setup and provider policies</summary>
            <p>
              Read docs/grok.md in the project. Copy .env.grok.example to
              .env.grok.local, restrict it to your user with chmod 600, add your
              key there and set NUTRILENS_GROK_ENABLED=true. Restart the
              localhost server. Never enter a key here or in chat. No API call
              is made during setup.
            </p>
            <p>
              <a
                className="text-link"
                href="https://docs.grok.com/developers/models/grok-4.3"
                target="_blank"
                rel="noreferrer"
              >
                Model and pricing
              </a>{' '}
              ·{' '}
              <a
                className="text-link"
                href="https://spacexsi.com/legal/faq-enterprise"
                target="_blank"
                rel="noreferrer"
              >
                Data handling
              </a>{' '}
              ·{' '}
              <a
                className="text-link"
                href="https://spacexsi.com/legal/terms-of-service-enterprise"
                target="_blank"
                rel="noreferrer"
              >
                Provider terms
              </a>
              . These links open only when selected. No model weights or local
              inference hardware required.
            </p>
          </details>
        </DialogContent>
      </Dialog>
    </section>
  );
}
