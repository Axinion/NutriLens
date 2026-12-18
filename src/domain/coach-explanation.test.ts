import { describe, expect, it } from 'vitest';
import { grokFixture } from '../../fixtures/grok';
import { coachFood } from '../../fixtures/coach';
import { explanationOptions, explanationContext } from './coach-explanation';
import {
  GROK,
  grokContextSchema,
  inputTokenReservation,
  providerRequest,
  validateFocus,
} from './grok-contract';

describe('bounded Grok context and fact-only output', () => {
  it('uses ranked USDA facts without notes, dates, raw entries, profiles or custom labels', () => {
    const { items, context, state, summaries } = grokFixture();
    expect(context.candidates.length).toBeGreaterThan(0);
    const encoded = JSON.stringify(context);
    for (const privateField of [
      'PRIVATE',
      state.date,
      'originalTimezone',
      'createdAt',
      'allergens',
      'referenceContext',
      state.entries[0]!.id,
      state.goal!.id,
    ])
      expect(encoded).not.toContain(privateField);
    expect(context.summary).toEqual([]);
    expect(summaries.length).toBeGreaterThan(0);
    const custom = { ...items[0]!, food: coachFood('private custom label') };
    expect(explanationOptions([custom])).toEqual([]);
    expect(
      context.candidates[0]!.facts.some((fact) =>
        fact.text.includes('Other nutrients may be unknown'),
      ),
    ).toBe(true);
    expect(
      explanationContext('addition', context.candidates, summaries).summary,
    ).toEqual(summaries);
  });
  it('requests no storage, tools, background processing or free text and bounds tokens/cost', () => {
    const { context } = grokFixture();
    const request = providerRequest(context);
    expect(request).toMatchObject({
      model: GROK.model,
      store: false,
      stream: false,
      max_output_tokens: 1024,
    });
    expect(request.tools).toEqual([]);
    expect(request.reasoning.effort).toBe('none');
    expect(request.tool_choice).toBe('none');
    expect(request.search_parameters.mode).toBe('off');
    expect(request).not.toHaveProperty('previous_response_id');
    expect(inputTokenReservation(context)).toBeLessThan(GROK.inputTokenLimit);
    expect(
      (GROK.inputTokenLimit * GROK.inputUsdPerMillion +
        GROK.outputTokenLimit * GROK.outputUsdPerMillion) /
        1e6,
    ).toBeLessThan(GROK.reserveUsd);
  });
  it('accepts valid focus IDs and preserves local text and candidate ranking', () => {
    const { context, focus } = grokFixture();
    expect(validateFocus(focus, context)).toEqual(focus);
  });
  it.each([
    'unsupported food',
    'invented nutrient value',
    'clinical claim',
    'prompt injection',
  ])('rejects %s instead of displaying provider prose', (text) => {
    const { context, focus } = grokFixture();
    expect(() => validateFocus({ ...focus, text }, context)).toThrow();
    expect(() =>
      validateFocus(
        {
          explanations: [
            { ...focus.explanations[0], focusFactIds: ['c0.f99'] },
          ],
        },
        context,
      ),
    ).toThrow();
  });
  it('rejects duplicate/cross-candidate facts and missing or reordered candidates', () => {
    const { context, focus } = grokFixture();
    const other = {
      ...context.candidates[0]!,
      ref: 'c1',
      facts: [{ id: 'c1.f0', text: 'Isolated protocol test fact' }],
    };
    const two = explanationContext(
      'addition',
      [context.candidates[0]!, other],
      [],
    );
    expect(() => validateFocus(focus, two)).toThrow();
    expect(() =>
      validateFocus(
        {
          explanations: [
            { candidateRef: 'c1', focusFactIds: ['c1.f0'] },
            focus.explanations[0],
          ],
        },
        two,
      ),
    ).toThrow();
    expect(() =>
      validateFocus(
        {
          explanations: [
            { candidateRef: 'c0', focusFactIds: ['c1.f0'] },
            { candidateRef: 'c1', focusFactIds: ['c1.f0'] },
          ],
        },
        two,
      ),
    ).toThrow();
    expect(() =>
      validateFocus(
        {
          explanations: [
            { candidateRef: 'c0', focusFactIds: ['c0.f0', 'c0.f0'] },
          ],
        },
        context,
      ),
    ).toThrow();
  });
  it('rejects oversize, unexpected profile fields and duplicate context identities', () => {
    const { context } = grokFixture();
    expect(
      grokContextSchema.safeParse({ ...context, fullDiary: [] }).success,
    ).toBe(false);
    expect(
      grokContextSchema.safeParse({
        ...context,
        candidates: [context.candidates[0], context.candidates[0]],
      }).success,
    ).toBe(false);
    expect(
      grokContextSchema.safeParse({
        ...context,
        candidates: [{ ...context.candidates[0], name: 'x'.repeat(501) }],
      }).success,
    ).toBe(false);
    const huge = structuredClone(context);
    huge.summary = Array.from({ length: 16 }, (_, i) => ({
      nutrientId: String(1000 + i),
      text: 'é'.repeat(350),
    }));
    expect(grokContextSchema.safeParse(huge).success).toBe(false);
  });
});
