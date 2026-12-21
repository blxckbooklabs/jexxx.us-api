/**
 * Public read-only VEIL live article catalog routes (/api/v1/veil/*).
 *
 * Syncs live from https://veil.jexxx.us/feed.xml with a 60s TTL cache +
 * authenticated POST /api/v1/veil/revalidate instant cache bust.
 */
export interface PublicVeilArticle {
    slug: string;
    title: string;
    description: string;
    publishedAt: string;
    author?: string;
    category?: string;
    url: string;
    body: string;
    bodyFormat: "html" | "markdown";
}
export declare function veilRoutes(server: any): Promise<void>;
