import { isLangfuseConfigured, langfuse } from '../lib/langfuse.js';

const TRACE_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

function sanitizeTraceId(raw: unknown, userId?: string): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    if (!TRACE_ID_RE.test(trimmed)) return undefined;
    // Namespace client-supplied trace IDs to the authenticated user to prevent cross-user trace poisoning.
    return userId ? `${userId}:${trimmed}` : undefined;
}

export const tracingMiddleware = async (request: any, _reply: any) => {
    if (!isLangfuseConfigured) return;

    const traceId = sanitizeTraceId(request.headers?.['x-trace-id'], request.userId);
    const safePath = String(request.url || '').split('?')[0];

    try {
        const trace = langfuse.trace({
            ...(traceId ? { id: traceId } : {}),
            name: `${request.method} ${safePath}`,
            userId: request.userId,
            metadata: {
                path: safePath,
                method: request.method,
            },
        });

        request.trace = trace;
    } catch (err) {
        request.log?.warn?.({ err }, 'tracing.create_failed');
    }
};

export const tracingResponseHook = async (request: any, reply: any) => {
    if (!request.trace) return;
    try {
        request.trace.update({
            output: {
                statusCode: reply.statusCode,
            },
        });
    } catch (err) {
        request.log?.warn?.({ err }, 'tracing.update_failed');
    }
};