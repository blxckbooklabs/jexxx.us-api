/**
 * Public read-only JEXXXUS Music live catalog routes (/api/v1/music/*).
 *
 * Merges live https://music.jexxx.us/llms.txt links with the canonical
 * Crucifly Records catalog, 60s TTL cache + POST /api/v1/music/revalidate.
 */
export interface PublicMusicEntry {
    slug: string;
    title: string;
    description: string;
    category: string;
    url: string;
    tags: string[];
}
export declare function musicRoutes(server: any): Promise<void>;
