import { Langfuse } from 'langfuse';
import dotenv from 'dotenv';
// Load env from root if needed
dotenv.config();
const publicKey = process.env.LANGFUSE_PUBLIC_KEY || '';
const secretKey = process.env.LANGFUSE_SECRET_KEY || '';
const baseUrl = process.env.LANGFUSE_HOST || 'http://localhost:3000';
export const isLangfuseConfigured = Boolean(publicKey && secretKey);
if (!isLangfuseConfigured) {
    console.warn('Langfuse credentials missing. Sovereign Nervous System is partially offline.');
}
export const langfuse = new Langfuse({
    publicKey,
    secretKey,
    baseUrl,
    flushAt: 1, // Flush immediately for dev/debugging
});
export default langfuse;
//# sourceMappingURL=langfuse.js.map