/**
 * Public read-only JEXXXUS | TV live catalog routes (/api/v1/tv/*).
 *
 * Queries Supabase `api.videos` directly (status=approved, excluding promo_welcome)
 * with live views, likes/saves/shares, DevotionRank v2 ranking_score & trending_score,
 * categories, tags, and channels. Never exposes private stream/embed URLs.
 *
 * Short 60s TTL cache ensures newly published batches of TV videos and engagement
 * metrics sync automatically across BLXCKCHAT, BLXCKCHAT Mini, and JEXXXUS | CLI.
 */
export interface PublicTvVideo {
    id: string;
    slug: string;
    title: string;
    description: string;
    url: string;
    channel?: string;
    duration?: string;
    thumbnail?: string;
    categories: string[];
    tags: string[];
    uploadDate?: string;
    views: number;
    interactions: {
        likes: number;
        saves: number;
        shares: number;
    };
    rankingScore: number;
    trendingScore: number;
}
export declare function tvRoutes(server: any): Promise<void>;
