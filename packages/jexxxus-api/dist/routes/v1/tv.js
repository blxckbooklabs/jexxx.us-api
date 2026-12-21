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
import { authorizeRevalidateRequest } from "../../lib/revalidate-auth.js";
const TV_BASE_URL = "https://tv.jexxx.us";
const DEFAULT_SUPABASE_URL = "https://yhemdcbzdangqkthqfsd.supabase.co";
const CACHE_TTL_MS = 60_000;
let catalogCache = null;
let inflightCatalogFetch = null;
function slugify(text) {
    return text
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .trim()
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "");
}
function parseViews(v) {
    if (typeof v === "number" && Number.isFinite(v))
        return Math.max(0, Math.round(v));
    if (typeof v !== "string")
        return 0;
    const cleaned = v.trim().replace(/,/g, "").replace(/\+$/, "");
    const num = Number.parseFloat(cleaned);
    if (Number.isNaN(num))
        return 0;
    const lower = cleaned.toLowerCase();
    if (lower.endsWith("m"))
        return Math.round(num * 1_000_000);
    if (lower.endsWith("k"))
        return Math.round(num * 1_000);
    return Math.max(0, Math.round(num));
}
function normalizeCategories(value) {
    if (!value)
        return [];
    if (Array.isArray(value))
        return value.map((c) => String(c).trim()).filter(Boolean);
    return String(value)
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
}
function normalizeRow(row) {
    const title = row.title?.trim();
    const slug = row.slug?.trim() ? slugify(row.slug) : row.id ? slugify(row.id) : "";
    if (!title || !slug)
        return null;
    const video = {
        id: String(row.id),
        slug,
        title,
        description: row.description?.trim() || title,
        url: `${TV_BASE_URL}/video/${slug}`,
        categories: normalizeCategories(row.category),
        tags: Array.isArray(row.tags) ? row.tags.filter(Boolean) : [],
        views: parseViews(row.views),
        interactions: {
            likes: Number(row.likes ?? 0) || 0,
            saves: Number(row.saves ?? 0) || 0,
            shares: Number(row.shares ?? 0) || 0,
        },
        rankingScore: Number(row.ranking_score ?? 0) || 0,
        trendingScore: Number(row.trending_score ?? 0) || 0,
    };
    if (row.channel?.trim())
        video.channel = row.channel.trim();
    if (row.duration?.trim())
        video.duration = row.duration.trim();
    const thumb = row.thumbnail_url?.trim() || row.thumbnail?.trim();
    if (thumb)
        video.thumbnail = thumb;
    if (row.created_at)
        video.uploadDate = row.created_at;
    return video;
}
async function fetchLiveTvCatalog(force = false) {
    const now = Date.now();
    if (!force && catalogCache && now - catalogCache.fetchedAt < CACHE_TTL_MS) {
        return catalogCache;
    }
    if (!force && inflightCatalogFetch) {
        return inflightCatalogFetch;
    }
    const run = (async () => {
        const supabaseUrl = (process.env.TV_SUPABASE_URL ||
            process.env.SUPABASE_URL ||
            DEFAULT_SUPABASE_URL).replace(/\/$/, "");
        const supabaseKey = process.env.TV_SUPABASE_SERVICE_ROLE_KEY ||
            process.env.SUPABASE_SERVICE_ROLE_KEY ||
            process.env.SUPABASE_SERVICE_KEY ||
            process.env.TV_SUPABASE_ANON_KEY ||
            process.env.SUPABASE_ANON_KEY ||
            "";
        if (!supabaseKey) {
            if (catalogCache)
                return catalogCache;
            throw new Error("Supabase credentials unavailable for live TV catalog");
        }
        const selectFields = [
            "id",
            "slug",
            "title",
            "description",
            "channel",
            "duration",
            "thumbnail",
            "views",
            "likes",
            "saves",
            "shares",
            "tags",
            "category",
            "ranking_score",
            "trending_score",
            "created_at",
        ].join(",");
        const endpoint = `${supabaseUrl}/rest/v1/videos?status=eq.approved&id=neq.promo_welcome&select=${selectFields}&order=ranking_score.desc.nullslast,created_at.desc&limit=2000`;
        const resp = await fetch(endpoint, {
            headers: {
                apikey: supabaseKey,
                Authorization: `Bearer ${supabaseKey}`,
                "Accept-Profile": "api",
            },
        });
        if (!resp.ok) {
            // Fallback select without optional columns if schema varies
            const fallbackSelect = "id,slug,title,description,channel,duration,views,tags,category,ranking_score,trending_score,created_at";
            const fallbackResp = await fetch(`${supabaseUrl}/rest/v1/videos?status=eq.approved&id=neq.promo_welcome&select=${fallbackSelect}&order=ranking_score.desc.nullslast,created_at.desc&limit=2000`, {
                headers: {
                    apikey: supabaseKey,
                    Authorization: `Bearer ${supabaseKey}`,
                    "Accept-Profile": "api",
                },
            });
            if (!fallbackResp.ok) {
                if (catalogCache)
                    return catalogCache;
                throw new Error(`Supabase api.videos query failed (${fallbackResp.status})`);
            }
            const rawFallback = (await fallbackResp.json());
            const videos = rawFallback.map(normalizeRow).filter((v) => v !== null);
            catalogCache = { fetchedAt: Date.now(), videos };
            return catalogCache;
        }
        const raw = (await resp.json());
        const videos = raw.map(normalizeRow).filter((v) => v !== null);
        catalogCache = { fetchedAt: Date.now(), videos };
        return catalogCache;
    })();
    if (!force) {
        inflightCatalogFetch = run.finally(() => {
            inflightCatalogFetch = null;
        });
        return inflightCatalogFetch;
    }
    return run;
}
function normalizeSearch(value) {
    return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function matchesQuery(video, q) {
    const needle = normalizeSearch(q);
    if (!needle)
        return true;
    const hay = normalizeSearch([
        video.title,
        video.description,
        video.slug,
        video.channel,
        ...video.categories,
        ...video.tags,
    ]
        .filter(Boolean)
        .join(" "));
    return hay.includes(needle);
}
export async function tvRoutes(server) {
    server.addHook("onSend", async (_req, reply) => {
        if (!reply.getHeader("Cache-Control")) {
            reply.header("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
        }
    });
    /**
     * GET /api/v1/tv/videos
     * Full live approved video list with optional q, category, channel, sort, limit.
     */
    server.get("/videos", async (request, reply) => {
        try {
            const query = (request.query ?? {});
            const { videos, fetchedAt } = await fetchLiveTvCatalog(false);
            let filtered = videos;
            if (query.category?.trim()) {
                const target = query.category.trim().toLowerCase();
                filtered = filtered.filter((v) => v.categories.some((c) => c.toLowerCase() === target));
            }
            if (query.channel?.trim()) {
                const target = query.channel.trim().toLowerCase();
                filtered = filtered.filter((v) => v.channel?.toLowerCase() === target);
            }
            if (query.q?.trim()) {
                filtered = filtered.filter((v) => matchesQuery(v, query.q));
            }
            const sort = (query.sort ?? "devotion").toLowerCase();
            if (sort === "trending") {
                filtered = [...filtered].sort((a, b) => b.trendingScore - a.trendingScore);
            }
            else if (sort === "views") {
                filtered = [...filtered].sort((a, b) => b.views - a.views);
            }
            else if (sort === "recent") {
                filtered = [...filtered].sort((a, b) => new Date(b.uploadDate ?? 0).getTime() - new Date(a.uploadDate ?? 0).getTime());
            }
            const limit = query.limit ? Math.min(2000, Math.max(1, Number(query.limit) || 2000)) : 2000;
            const sliced = filtered.slice(0, limit);
            return {
                source: "supabase-live",
                baseUrl: TV_BASE_URL,
                total: videos.length,
                matched: filtered.length,
                count: sliced.length,
                fetchedAt: new Date(fetchedAt).toISOString(),
                videos: sliced,
            };
        }
        catch (err) {
            request.log?.error?.({ err }, "tv.videos.error");
            reply.code(503);
            return {
                error: "tv_catalog_unavailable",
                message: "TV catalog temporarily unavailable.",
            };
        }
    });
    /**
     * GET /api/v1/tv/catalog — summary stats + categories + channels
     */
    server.get("/catalog", async (request, reply) => {
        try {
            const { videos, fetchedAt } = await fetchLiveTvCatalog(false);
            const categoryCounts = new Map();
            const channelCounts = new Map();
            let totalViews = 0;
            for (const v of videos) {
                totalViews += v.views;
                for (const c of v.categories) {
                    categoryCounts.set(c, (categoryCounts.get(c) ?? 0) + 1);
                }
                if (v.channel) {
                    channelCounts.set(v.channel, (channelCounts.get(v.channel) ?? 0) + 1);
                }
            }
            return {
                source: "supabase-live",
                baseUrl: TV_BASE_URL,
                totalVideos: videos.length,
                totalViews,
                fetchedAt: new Date(fetchedAt).toISOString(),
                categories: [...categoryCounts.entries()]
                    .sort((a, b) => b[1] - a[1])
                    .map(([name, count]) => ({ name, count })),
                channels: [...channelCounts.entries()]
                    .sort((a, b) => b[1] - a[1])
                    .map(([name, count]) => ({ name, count })),
            };
        }
        catch (err) {
            request.log?.error?.({ err }, "tv.catalog.error");
            reply.code(503);
            return {
                error: "tv_catalog_unavailable",
                message: "TV catalog temporarily unavailable.",
            };
        }
    });
    /**
     * GET /api/v1/tv/trending — top trending / DevotionRank v2 videos
     */
    server.get("/trending", async (request, reply) => {
        try {
            const query = (request.query ?? {});
            const limit = Math.min(100, Math.max(1, Number(query.limit) || 18));
            const { videos, fetchedAt } = await fetchLiveTvCatalog(false);
            const ranked = [...videos]
                .sort((a, b) => (b.trendingScore || b.rankingScore || b.views) -
                (a.trendingScore || a.rankingScore || a.views))
                .slice(0, limit);
            return {
                source: "supabase-live",
                count: ranked.length,
                fetchedAt: new Date(fetchedAt).toISOString(),
                videos: ranked,
            };
        }
        catch (err) {
            request.log?.error?.({ err }, "tv.trending.error");
            reply.code(503);
            return {
                error: "tv_catalog_unavailable",
                message: "TV catalog temporarily unavailable.",
            };
        }
    });
    /**
     * GET /api/v1/tv/categories — distinct sorted categories with counts
     */
    server.get("/categories", async (request, reply) => {
        try {
            const { videos, fetchedAt } = await fetchLiveTvCatalog(false);
            const counts = new Map();
            for (const v of videos) {
                for (const c of v.categories) {
                    counts.set(c, (counts.get(c) ?? 0) + 1);
                }
            }
            return {
                source: "supabase-live",
                fetchedAt: new Date(fetchedAt).toISOString(),
                categories: [...counts.entries()]
                    .sort((a, b) => a[0].localeCompare(b[0]))
                    .map(([name, count]) => ({ name, count })),
            };
        }
        catch (err) {
            request.log?.error?.({ err }, "tv.categories.error");
            reply.code(503);
            return {
                error: "tv_catalog_unavailable",
                message: "TV catalog temporarily unavailable.",
            };
        }
    });
    /**
     * GET /api/v1/tv/videos/:slug — single video lookup by slug or id
     */
    server.get("/videos/:slug", async (request, reply) => {
        try {
            const rawSlug = String(request.params?.slug ?? "").trim();
            const targetSlug = slugify(rawSlug);
            const { videos } = await fetchLiveTvCatalog(false);
            const match = videos.find((v) => v.slug === targetSlug || v.id === rawSlug) ?? null;
            if (!match) {
                reply.code(404);
                return { error: "not_found", message: "Video not found" };
            }
            return match;
        }
        catch (err) {
            request.log?.error?.({ err }, "tv.video_detail.error");
            reply.code(503);
            return {
                error: "tv_catalog_unavailable",
                message: "TV catalog temporarily unavailable.",
            };
        }
    });
    /**
     * POST /api/v1/tv/revalidate — instant webhook/admin cache bust for api.videos
     */
    server.post("/revalidate", async (request, reply) => {
        const auth = await authorizeRevalidateRequest(request);
        if (!auth.ok) {
            reply.code(auth.status);
            return { error: "unauthorized", message: auth.message };
        }
        try {
            catalogCache = null;
            const fresh = await fetchLiveTvCatalog(true);
            reply.header("Cache-Control", "no-store");
            return {
                ok: true,
                via: auth.via,
                totalVideos: fresh.videos.length,
                fetchedAt: new Date(fresh.fetchedAt).toISOString(),
            };
        }
        catch (err) {
            request.log?.error?.({ err }, "tv.revalidate.error");
            reply.code(503);
            return {
                error: "tv_revalidate_failed",
                message: "TV catalog revalidation failed.",
            };
        }
    });
}
//# sourceMappingURL=tv.js.map