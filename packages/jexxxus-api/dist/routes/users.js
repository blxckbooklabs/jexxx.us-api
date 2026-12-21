import { z } from 'zod';
import { createUserSupabaseClient, loadApiSupabaseEnv } from '../lib/user-supabase.js';
// Schema for user profile creation/update
const userProfileSchema = z.object({
    displayName: z.string().min(1).max(100),
    bio: z.string().max(500).optional(),
    avatarUrl: z.string().url().optional(),
    preferences: z.object({
        theme: z.enum(['light', 'dark', 'system']),
        notifications: z.object({
            email: z.boolean(),
            push: z.boolean(),
            inApp: z.boolean(),
        }),
        privacy: z.object({
            profileVisibility: z.enum(['public', 'private', 'connections-only']),
            activityVisibility: z.enum(['public', 'private', 'connections-only']),
        }),
    }),
});
function getUserProfileClient(request) {
    const env = loadApiSupabaseEnv();
    const accessToken = request.accessToken;
    if (!env || !accessToken)
        return null;
    return createUserSupabaseClient(env.supabaseUrl, env.supabaseAnonKey, async () => accessToken, 'nxt');
}
export const userRoutes = async (fastify) => {
    // Get user profile
    fastify.get('/:userId/profile', async (request, reply) => {
        const { userId } = request.params;
        if (userId !== request.userId) {
            return reply.status(403).send({ error: 'Unauthorized' });
        }
        const client = getUserProfileClient(request);
        if (!client) {
            return reply.status(503).send({ error: 'Database unavailable' });
        }
        const { data, error } = await client
            .from('user_profiles')
            .select('*')
            .eq('user_id', userId)
            .single();
        if (error) {
            request.log?.error?.({ err: error }, 'users.profile.get_failed');
            return reply.status(500).send({ error: 'Failed to load user profile' });
        }
        return data;
    });
    // Create or update user profile
    fastify.put('/:userId/profile', async (request, reply) => {
        const { userId } = request.params;
        if (userId !== request.userId) {
            return reply.status(403).send({ error: 'Unauthorized' });
        }
        const client = getUserProfileClient(request);
        if (!client) {
            return reply.status(503).send({ error: 'Database unavailable' });
        }
        try {
            const profile = userProfileSchema.parse(request.body);
            const { data, error } = await client
                .from('user_profiles')
                .upsert({
                user_id: userId,
                ...profile,
                updated_at: new Date().toISOString(),
            })
                .select()
                .single();
            if (error) {
                request.log?.error?.({ err: error }, 'users.profile.upsert_failed');
                return reply.status(500).send({ error: 'Failed to update user profile' });
            }
            return data;
        }
        catch (error) {
            if (error instanceof z.ZodError) {
                return reply.status(400).send({ error: error.errors });
            }
            request.log?.error?.({ err: error }, 'users.profile.put_error');
            return reply.status(500).send({ error: 'Internal server error' });
        }
    });
    // Delete user profile
    fastify.delete('/:userId/profile', async (request, reply) => {
        const { userId } = request.params;
        if (userId !== request.userId) {
            return reply.status(403).send({ error: 'Unauthorized' });
        }
        const client = getUserProfileClient(request);
        if (!client) {
            return reply.status(503).send({ error: 'Database unavailable' });
        }
        const { error } = await client
            .from('user_profiles')
            .delete()
            .eq('user_id', userId);
        if (error) {
            request.log?.error?.({ err: error }, 'users.profile.delete_failed');
            return reply.status(500).send({ error: 'Failed to delete user profile' });
        }
        return reply.status(204).send();
    });
};
//# sourceMappingURL=users.js.map