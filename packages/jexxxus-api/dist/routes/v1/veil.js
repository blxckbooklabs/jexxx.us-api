/**
 * Public read-only VEIL live article catalog routes (/api/v1/veil/*).
 *
 * Syncs live from https://veil.jexxx.us/feed.xml with a 60s TTL cache +
 * authenticated POST /api/v1/veil/revalidate instant cache bust.
 */
import { authorizeRevalidateRequest } from "../../lib/revalidate-auth.js";
const VEIL_BASE_URL = "https://veil.jexxx.us";
const CACHE_TTL_MS = 60_000;
let veilCache = null;
let inflightVeilFetch = null;
function decodeXml(value) {
    return value
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, "&");
}
function extractTag(block, tag) {
    const patterns = [
        new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>`, "i"),
        new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"),
    ];
    for (const p of patterns) {
        const m = block.match(p);
        if (m?.[1])
            return decodeXml(m[1].trim());
    }
    return undefined;
}
function slugFromUrl(url) {
    const parts = url.replace(/\/$/, "").split("/").filter(Boolean);
    return (parts[parts.length - 1] ?? "").toLowerCase();
}
function parseRss(xml) {
    const items = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
    const articles = [];
    for (const item of items) {
        const title = extractTag(item, "title");
        const link = extractTag(item, "link");
        if (!title || !link)
            continue;
        const slug = slugFromUrl(link);
        if (!slug)
            continue;
        const description = extractTag(item, "description") ?? title;
        const contentEncoded = extractTag(item, "content:encoded");
        const pubDate = extractTag(item, "pubDate") ?? "";
        const category = extractTag(item, "category");
        const author = extractTag(item, "dc:creator") ?? extractTag(item, "author");
        const article = {
            slug,
            title,
            description,
            publishedAt: pubDate,
            url: link,
            body: contentEncoded ?? description,
            bodyFormat: contentEncoded ? "html" : "markdown",
        };
        if (category)
            article.category = category;
        if (author)
            article.author = author;
        articles.push(article);
    }
    return articles;
}
async function fetchLiveVeilCatalog(force = false) {
    const now = Date.now();
    if (!force && veilCache && now - veilCache.fetchedAt < CACHE_TTL_MS) {
        return veilCache;
    }
    if (!force && inflightVeilFetch) {
        return inflightVeilFetch;
    }
    const run = (async () => {
        const resp = await fetch(`${VEIL_BASE_URL}/feed.xml`, {
            headers: { Accept: "application/rss+xml, application/xml, text/xml, */*" },
            signal: AbortSignal.timeout(10_000),
        });
        if (!resp.ok) {
            if (veilCache)
                return veilCache;
            throw new Error(`VEIL feed fetch failed (${resp.status})`);
        }
        const xml = await resp.text();
        const articles = parseRss(xml);
        veilCache = { fetchedAt: Date.now(), articles };
        return veilCache;
    })();
    if (!force) {
        inflightVeilFetch = run.finally(() => {
            inflightVeilFetch = null;
        });
        return inflightVeilFetch;
    }
    return run;
}
export async function veilRoutes(server) {
    server.addHook("onSend", async (_req, reply) => {
        if (!reply.getHeader("Cache-Control")) {
            reply.header("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
        }
    });
    server.get("/articles", async (request, reply) => {
        try {
            const query = (request.query ?? {});
            const { articles, fetchedAt } = await fetchLiveVeilCatalog(false);
            let filtered = articles;
            if (query.category?.trim()) {
                const target = query.category.trim().toLowerCase();
                filtered = filtered.filter((a) => a.category?.toLowerCase() === target);
            }
            if (query.q?.trim()) {
                const needle = query.q.trim().toLowerCase();
                filtered = filtered.filter((a) => `${a.title} ${a.description} ${a.category ?? ""} ${a.author ?? ""} ${a.slug}`
                    .toLowerCase()
                    .includes(needle));
            }
            const limit = query.limit ? Math.min(500, Math.max(1, Number(query.limit) || 500)) : 500;
            const sliced = filtered.slice(0, limit);
            return {
                source: "veil-live",
                baseUrl: VEIL_BASE_URL,
                total: articles.length,
                matched: filtered.length,
                count: sliced.length,
                fetchedAt: new Date(fetchedAt).toISOString(),
                articles: sliced,
            };
        }
        catch (err) {
            request.log?.error?.({ err }, "veil.articles.error");
            reply.code(503);
            return {
                error: "veil_catalog_unavailable",
                message: "VEIL catalog temporarily unavailable.",
            };
        }
    });
    server.get("/articles/:slug", async (request, reply) => {
        try {
            const slug = String(request.params?.slug ?? "").trim().toLowerCase();
            const { articles } = await fetchLiveVeilCatalog(false);
            const match = articles.find((a) => a.slug === slug) ?? null;
            if (!match) {
                reply.code(404);
                return { error: "not_found", message: "VEIL article not found" };
            }
            return match;
        }
        catch (err) {
            request.log?.error?.({ err }, "veil.article_detail.error");
            reply.code(503);
            return {
                error: "veil_catalog_unavailable",
                message: "VEIL catalog temporarily unavailable.",
            };
        }
    });
    server.get("/categories", async (request, reply) => {
        try {
            const { articles, fetchedAt } = await fetchLiveVeilCatalog(false);
            const counts = new Map();
            for (const a of articles) {
                if (a.category)
                    counts.set(a.category, (counts.get(a.category) ?? 0) + 1);
            }
            return {
                source: "veil-live",
                fetchedAt: new Date(fetchedAt).toISOString(),
                categories: [...counts.entries()]
                    .sort((a, b) => a[0].localeCompare(b[0]))
                    .map(([name, count]) => ({ name, count })),
            };
        }
        catch (err) {
            request.log?.error?.({ err }, "veil.categories.error");
            reply.code(503);
            return {
                error: "veil_catalog_unavailable",
                message: "VEIL catalog temporarily unavailable.",
            };
        }
    });
    server.post("/revalidate", async (request, reply) => {
        const auth = await authorizeRevalidateRequest(request);
        if (!auth.ok) {
            reply.code(auth.status);
            return { error: "unauthorized", message: auth.message };
        }
        try {
            veilCache = null;
            const fresh = await fetchLiveVeilCatalog(true);
            reply.header("Cache-Control", "no-store");
            return {
                ok: true,
                via: auth.via,
                totalArticles: fresh.articles.length,
                fetchedAt: new Date(fresh.fetchedAt).toISOString(),
            };
        }
        catch (err) {
            request.log?.error?.({ err }, "veil.revalidate.error");
            reply.code(503);
            return {
                error: "veil_revalidate_failed",
                message: "VEIL catalog revalidation failed.",
            };
        }
    });
}
//# sourceMappingURL=veil.js.map