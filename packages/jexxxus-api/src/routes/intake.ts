import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
// import { supabase } from '../lib/supabase.js'; // Disabled for local testing

// Schema for JEXXXUS intake
const intakeSchema = z.object({
    stage_name: z.string().min(1).max(100),
    contact_method: z.string().min(1).max(255),
    raw_dossier: z.string().optional(),
    archetype: z.string().optional(),
    referral_source: z.string().optional().default('JEXXXUS'),
});

export const intakeRoutes = async (server: FastifyInstance) => {
    server.post(
        '/',
        async (request: FastifyRequest, reply: FastifyReply) => {
            try {
                const submission = intakeSchema.parse(request.body);

                (request as any).log?.info?.(
                    {
                        archetype: submission.archetype ?? null,
                        referral_source: submission.referral_source,
                        has_dossier: Boolean(submission.raw_dossier),
                    },
                    'intake.validated_not_persisted',
                );

                // Persistence is currently disabled; return 501 rather than a false 200 confirmation.
                return reply.status(501).send({
                    status: 'not_implemented',
                    message: 'Intake persistence is currently disabled.',
                });
            } catch (error) {
                if (error instanceof z.ZodError) {
                    return reply.status(400).send({ error: 'Validation failed' });
                }
                (request as any).log?.error?.({ err: error }, 'intake.error');
                return reply.status(500).send({ error: 'Internal Server Error' });
            }
        }
    );
};
