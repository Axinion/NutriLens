import {
  GROK,
  grokResultSchema,
  grokStatusSchema,
  validateFocus,
  type GrokContext,
} from '@/domain/grok-contract';

const errors: Record<string, string> = {
  disabled: 'The optional adapter is disabled.',
  'no-key': 'No server-side Grok key is configured.',
  'budget-unavailable':
    'Local usage accounting is unavailable. Check the private setup documentation.',
  'daily-limit': 'The local daily request or cost limit has been reached.',
  'rate-limit':
    'The local request limit has been reached. Wait at least one minute before a new request.',
  busy: 'Another optional request is running.',
  'invalid-session':
    'The local adapter restarted. Close this preview and review a new request.',
  'credentials-rejected': 'Grok rejected the server-side credentials.',
  'provider-quota': 'Grok reported a billing or quota limit.',
  'provider-rate-limit': 'Grok reported a rate limit.',
  'provider-error': 'Grok is unavailable or the network request failed.',
  'invalid-output':
    'Grok returned an unsupported response, which was discarded.',
  timeout: 'The optional request timed out.',
};
export const fallbackMessage = (code: string) =>
  `${errors[code] ?? 'The optional request could not be completed.'} Deterministic explanations remain available. No automatic retry was made.`;
async function localPost(
  path: 'status' | 'explain',
  body: unknown,
  signal: AbortSignal,
) {
  const response = await fetch(`/api/grok/${path}`, {
    method: 'POST',
    credentials: 'omit',
    cache: 'no-store',
    signal,
    headers: { 'Content-Type': 'application/json', 'X-NutriLens-Request': '1' },
    body: JSON.stringify(body),
  });
  // Bounded local responses as well as bounded provider responses.
  const reader = response.body?.getReader();
  if (!reader) throw new Error('provider-error');
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      bytes += result.value.byteLength;
      if (bytes > GROK.responseBytes) throw new Error('invalid-output');
      chunks.push(result.value);
    }
    const combined = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const value: unknown = JSON.parse(new TextDecoder().decode(combined));
    if (!response.ok) {
      const code =
        typeof value === 'object' &&
        value &&
        'error' in value &&
        typeof value.error === 'string'
          ? value.error
          : 'provider-error';
      throw new Error(Object.hasOwn(errors, code) ? code : 'provider-error');
    }
    return value;
  } finally {
    await reader.cancel().catch(() => {});
  }
}
export async function grokStatus(signal: AbortSignal) {
  return grokStatusSchema.parse(await localPost('status', {}, signal));
}
export async function grokExplain(
  context: GrokContext,
  token: string,
  signal: AbortSignal,
) {
  const result = grokResultSchema.parse(
    await localPost('explain', { token, consent: true, context }, signal),
  );
  validateFocus(result.focus, context);
  return result;
}
