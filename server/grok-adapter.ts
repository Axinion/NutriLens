import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import {
  GROK,
  grokContextSchema,
  inputTokenReservation,
  providerRequest,
  validateFocus,
} from '../src/domain/grok-contract.ts';
import { BudgetError, GrokBudget } from './grok-budget.ts';

const ORIGIN = 'http://localhost:5173';
type AdapterOptions = {
  enabled: boolean;
  apiKey: string;
  budgetDirectory: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
};
const requestSchema = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/),
    consent: z.literal(true),
    context: grokContextSchema,
  })
  .strict();
const tokensSchema = z.object({
  input_tokens: z.number().int().min(0).max(GROK.inputTokenLimit),
  output_tokens: z.number().int().min(0).max(GROK.outputTokenLimit),
  output_tokens_details: z
    .object({ reasoning_tokens: z.literal(0).optional() })
    .optional(),
});
const envelopeSchema = z
  .object({
    model: z.literal(GROK.model),
    status: z.literal('completed'),
    error: z.null().optional(),
    output: z
      .array(
        z.union([
          z.object({ type: z.literal('reasoning') }).passthrough(),
          z
            .object({
              type: z.literal('message'),
              role: z.literal('assistant'),
              content: z
                .array(
                  z
                    .object({
                      type: z.literal('output_text'),
                      text: z.string().max(8000),
                    })
                    .passthrough(),
                )
                .length(1),
            })
            .passthrough(),
        ]),
      )
      .min(1)
      .max(4),
    usage: tokensSchema.optional(),
  })
  .passthrough();
class AdapterError extends Error {
  constructor(
    public code: string,
    public status = 400,
  ) {
    super(code);
  }
}
async function readRequest(request: IncomingMessage, signal: AbortSignal) {
  const abort = () => request.destroy(new Error('request-timeout'));
  signal.addEventListener('abort', abort, { once: true });
  const chunks: Buffer[] = [];
  let bytes = 0;
  try {
    for await (const chunk of request) {
      bytes += Buffer.byteLength(chunk);
      if (bytes > GROK.requestBytes)
        throw new AdapterError('payload-too-large', 413);
      chunks.push(Buffer.from(chunk));
    }
  } finally {
    signal.removeEventListener('abort', abort);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    throw new AdapterError('invalid-request');
  }
}
async function readProvider(response: Response) {
  if (!response.body) throw new AdapterError('invalid-output', 502);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > GROK.responseBytes)
        throw new AdapterError('invalid-output', 502);
      chunks.push(value);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
    } catch {
      throw new AdapterError('invalid-output', 502);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
export function validLocalRequest(request: IncomingMessage) {
  return (
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(
      request.socket.remoteAddress ?? '',
    ) &&
    request.headers.host === 'localhost:5173' &&
    request.headers.origin === ORIGIN &&
    request.headers['x-nutrilens-request'] === '1' &&
    (!request.headers['sec-fetch-site'] ||
      request.headers['sec-fetch-site'] === 'same-origin') &&
    !Object.keys(request.headers).some(
      (key) => key === 'forwarded' || key.startsWith('x-forwarded-'),
    )
  );
}
export function createGrokAdapter(options: AdapterOptions) {
  const token = randomBytes(32).toString('hex');
  const budget = new GrokBudget(options.budgetDirectory);
  const fetcher = options.fetcher ?? fetch;
  let inFlight = false;
  return async (
    request: IncomingMessage,
    response: ServerResponse,
    next: () => void,
  ) => {
    if (!request.url?.startsWith('/api/grok/')) {
      next();
      return;
    }
    // Never log headers, bodies, keys, provider errors or exception messages.
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Type', 'application/json');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const send = (status: number, body: unknown) => {
      response.statusCode = status;
      response.end(JSON.stringify(body));
    };
    if (!validLocalRequest(request)) {
      send(403, { error: 'local-origin-required' });
      return;
    }
    if (request.method !== 'POST') {
      send(405, { error: 'post-required' });
      return;
    }
    if (
      request.headers['content-type'] !== 'application/json' ||
      request.headers['content-encoding'] ||
      Number(request.headers['content-length'] ?? 0) > GROK.requestBytes
    ) {
      send(413, { error: 'invalid-payload' });
      return;
    }
    if (request.url === '/api/grok/status') {
      let usage = null,
        reason: 'ready' | 'disabled' | 'no-key' | 'budget-unavailable' =
          !options.enabled ? 'disabled' : !options.apiKey ? 'no-key' : 'ready';
      if (reason === 'ready') {
        try {
          usage = budget.usage();
        } catch {
          reason = 'budget-unavailable';
        }
      }
      send(200, {
        available: reason === 'ready',
        reason,
        token,
        model: GROK.model,
        usage,
      });
      request.resume();
      return;
    }
    if (request.url !== '/api/grok/explain') {
      send(404, { error: 'not-found' });
      return;
    }
    if (!options.enabled || !options.apiKey) {
      send(503, { error: !options.enabled ? 'disabled' : 'no-key' });
      return;
    }
    if (inFlight) {
      send(429, { error: 'busy' });
      return;
    }
    inFlight = true;
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      options.timeoutMs ?? GROK.timeoutMs,
    );
    const onClose = () => controller.abort();
    response.once('close', onClose);
    try {
      const parsed = requestSchema.safeParse(
        await readRequest(request, controller.signal),
      );
      if (!parsed.success) throw new AdapterError('invalid-request');
      const input = parsed.data;
      if (
        !timingSafeEqual(
          Buffer.from(input.token, 'hex'),
          Buffer.from(token, 'hex'),
        )
      )
        throw new AdapterError('invalid-session', 403);
      if (inputTokenReservation(input.context) > GROK.inputTokenLimit)
        throw new AdapterError('token-limit', 413);
      if (controller.signal.aborted) throw new AdapterError('timeout', 504);
      const usage = budget.reserve(); // durable reservation BEFORE any possibly billable request
      const outbound = await fetcher(GROK.endpoint, {
        method: 'POST',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(providerRequest(input.context)),
      });
      if (!outbound.ok) {
        await outbound.body?.cancel();
        const code =
          outbound.status === 401 || outbound.status === 403
            ? 'credentials-rejected'
            : outbound.status === 402
              ? 'provider-quota'
              : outbound.status === 429
                ? 'provider-rate-limit'
                : 'provider-error';
        throw new AdapterError(code, 502);
      }
      const envelope = envelopeSchema.safeParse(await readProvider(outbound));
      if (!envelope.success) throw new AdapterError('invalid-output', 502);
      const messages = envelope.data.output.filter(
        (item) => item.type === 'message',
      );
      if (messages.length !== 1) throw new AdapterError('invalid-output', 502);
      let focus;
      try {
        focus = validateFocus(
          JSON.parse(messages[0]!.content[0]!.text),
          input.context,
        );
      } catch {
        throw new AdapterError('invalid-output', 502);
      }
      if (controller.signal.aborted) throw new AdapterError('timeout', 504);
      send(200, {
        focus,
        model: GROK.model,
        usage,
        tokens: envelope.data.usage
          ? {
              input: envelope.data.usage.input_tokens,
              output: envelope.data.usage.output_tokens,
            }
          : null,
      });
    } catch (error) {
      if (!response.destroyed && !response.writableEnded) {
        const code = controller.signal.aborted
          ? 'timeout'
          : error instanceof BudgetError || error instanceof AdapterError
            ? error.code
            : 'provider-error';
        send(
          error instanceof AdapterError
            ? error.status
            : error instanceof BudgetError
              ? 429
              : 502,
          { error: code },
        );
      }
    } finally {
      clearTimeout(timer);
      response.removeListener('close', onClose);
      inFlight = false;
    }
  };
}
