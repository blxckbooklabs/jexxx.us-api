import { isSuperAdminClerkUser } from "../lib/super-admin.js";
/** Restrict route to JEXXXUS super-admin Clerk IDs from env allowlist. */
export async function requireSuperAdmin(request, reply) {
    const userId = request.userId;
    if (!userId || !isSuperAdminClerkUser(userId)) {
        // Returning the reply (not `false`) stops the hook chain — a second async
        // hook could otherwise let the route handler execute despite the 403.
        return reply.status(403).send({
            error: "forbidden",
            message: "Super-admin access required.",
        });
    }
    return true;
}
//# sourceMappingURL=super-admin-guard.js.map