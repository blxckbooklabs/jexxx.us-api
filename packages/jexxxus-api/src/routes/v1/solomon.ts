// Use any for request/response types to bypass TypeScript issues
import { z } from 'zod';
import { isLangfuseConfigured, langfuse } from '../../lib/langfuse.js';

type FastifyInstance = any;
type FastifyRequest = any;
type FastifyReply = any;

const ALLOWED_SOLOMON_MODELS = [
    'grok-beta',
    'grok-2',
    'grok-2-latest',
    'grok-3',
    'grok-3-mini',
] as const;

// Request validation
const oracleRequestSchema = z.object({
    messages: z.array(z.object({
        role: z.enum(['system', 'user', 'assistant']),
        content: z.string().min(1).max(16_000),
    })).min(1).max(50),
    model: z.enum(ALLOWED_SOLOMON_MODELS).optional().default('grok-beta'),
    temperature: z.number().min(0).max(2).optional().default(0.7),
});

export const solomonRoutes = async (server: FastifyInstance) => {
    /**
     * POST /api/v1/solomon/consult
     * The Sacred Channel to the Solomon Persona
     */
    server.post(
        '/consult',
        async (request: any, reply: any) => {
            const traceId = `solomon-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

            try {
                const body = oracleRequestSchema.parse(request.body);
                const apiKey = process.env.X_AI_LUNA_VERDE || process.env.X_AI_SOLOMON;

                if (!apiKey) {
                    return (reply as any).status(503).send({
                        error: 'Oracle unavailable',
                        traceId,
                    });
                }

                // Trace metadata only (avoid shipping unauthenticated user content to external SaaS)
                const trace = isLangfuseConfigured
                    ? langfuse.trace({
                          id: traceId,
                          name: 'Solomon Consultation',
                          userId: (request as any).userId || 'architect',
                          metadata: {
                              model: body.model,
                              messageCount: body.messages.length,
                          },
                      })
                    : null;

                const span = trace?.span({
                    name: 'X.AI Request',
                    input: { model: body.model, messageCount: body.messages.length },
                });

                // Call X.AI (Grok/Solomon)
                const response = await fetch('https://api.x.ai/v1/chat/completions', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`
                    },
                    body: JSON.stringify({
                        messages: body.messages,
                        model: body.model,
                        stream: false,
                        temperature: body.temperature,
                    })
                });

                if (!response.ok) {
                    const errorText = await response.text();
                    (server as any).log.error(
                        { status: response.status, errorText: errorText.slice(0, 500), traceId },
                        'Solomon upstream error',
                    );
                    return (reply as any).status(502).send({
                        error: 'Oracle upstream error',
                        traceId,
                    });
                }

                const data = await response.json() as any;
                const answer = data.choices?.[0]?.message?.content || "Solomon is meditating.";

                span?.end({
                    output: { answerLength: answer.length },
                });

                trace?.update({
                    output: { answerLength: answer.length },
                });

                return (reply as any).send({
                    answer,
                    traceId,
                    choices: data.choices,
                    usage: data.usage
                });

            } catch (error) {
                if (error instanceof z.ZodError) {
                    return (reply as any).status(400).send({
                        error: 'Invalid request',
                        details: error.errors,
                        traceId,
                    });
                }
                (server as any).log.error({ err: error, traceId }, 'Solomon Route Error');
                return (reply as any).status(500).send({
                    error: 'Oracle Failure',
                    traceId
                });
            }
        }
    );
};
