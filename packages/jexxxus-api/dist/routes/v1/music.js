/**
 * Public read-only JEXXXUS Music live catalog routes (/api/v1/music/*).
 *
 * Merges live https://music.jexxx.us/llms.txt links with the canonical
 * Crucifly Records catalog, 60s TTL cache + POST /api/v1/music/revalidate.
 */
import { authorizeRevalidateRequest } from "../../lib/revalidate-auth.js";
const MUSIC_BASE_URL = "https://music.jexxx.us";
const CACHE_TTL_MS = 60_000;
const CANONICAL_MUSIC_ENTRIES = [
    {
        slug: "home",
        title: "Crucifly Records — Home",
        description: "Christian hip-hop beats and gospel rap production from Memphis, TN.",
        category: "page",
        url: "https://music.jexxx.us/",
        tags: ["crucifly", "memphis", "jexxxus music"],
    },
    {
        slug: "beats",
        title: "Instrumentals — Beat Store",
        description: "Lease or exclusive Christian hip-hop instrumentals on music.jexxx.us.",
        category: "beats",
        url: "https://music.jexxx.us/#beats",
        tags: ["beats", "instrumentals", "traktrain"],
    },
    {
        slug: "kits",
        title: "Sound Kits & Sample Packs",
        description: "Gospel rap production kits — drum kits, melody loops, and sound design tools.",
        category: "kits",
        url: "https://music.jexxx.us/#kits",
        tags: ["kits", "sample packs", "drums"],
    },
    {
        slug: "traktrain-store",
        title: "Crucifly Records on Traktrain",
        description: "Full beat catalog — buy and lease faith-based instrumentals.",
        category: "distribution",
        url: "https://traktrain.com/a/cruciflyrecords",
        tags: ["traktrain", "beats", "license"],
    },
    {
        slug: "walk-on-wavs-kits",
        title: "Walk on WAVs — Browse Kits",
        description: "Sound kits and sample packs (Walk on WAVs / Prod. by Jesus series).",
        category: "kits",
        url: "https://linktr.ee/walkonwavs",
        tags: ["walk on wavs", "kits"],
    },
    {
        slug: "crucifly-records-label",
        title: "Crucifly Records — Label",
        description: "Independent Memphis label — electronic, experimental, hip-hop, ambient.",
        category: "label",
        url: "https://linktr.ee/cruciflyrecords",
        tags: ["crucifly records", "label", "memphis"],
    },
    {
        slug: "song-of-dylan",
        title: "Song of Dylan",
        description: "Solo electronic/ambient/experimental project — Notion hub, Linktree, SoundCloud.",
        category: "artist",
        url: "https://linktr.ee/songofdylan",
        tags: ["song of dylan", "electronic", "ambient"],
    },
    {
        slug: "lil-bible",
        title: "Lil' Bible",
        description: "Artist within the JEXXXUS garden — Linktree hub.",
        category: "artist",
        url: "https://linktr.ee/jexxxus",
        tags: ["lil bible", "artist"],
    },
    {
        slug: "soundcloud",
        title: "Crucifly Records on SoundCloud",
        description: "Primary streaming and discovery for label releases.",
        category: "streaming",
        url: "https://soundcloud.com/cruciflyrecords",
        tags: ["soundcloud", "stream"],
    },
];
let musicCache = null;
let inflightMusicFetch = null;
function parseLlmsLinks(text) {
    const discovered = [];
    const lines = text.split("\n");
    for (const line of lines) {
        const match = line.trim().match(/^-\s+\[?([^\]\:]+?)\]?(?:\((https?:\/\/[^\s)]+)\)|:\s+(https?:\/\/\S+))(?:\s*[-—:]\s*(.+))?$/);
        if (!match)
            continue;
        const title = match[1]?.trim();
        const url = (match[2] ?? match[3] ?? "").trim();
        const desc = match[4]?.trim() || title;
        if (!title || !url)
            continue;
        const slug = title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "");
        if (!slug)
            continue;
        discovered.push({
            slug,
            title,
            description: desc,
            category: "live",
            url,
            tags: ["music", "live"],
        });
    }
    return discovered;
}
async function fetchLiveMusicCatalog(force = false) {
    const now = Date.now();
    if (!force && musicCache && now - musicCache.fetchedAt < CACHE_TTL_MS) {
        return musicCache;
    }
    if (!force && inflightMusicFetch) {
        return inflightMusicFetch;
    }
    const run = (async () => {
        const byUrl = new Map();
        for (const entry of CANONICAL_MUSIC_ENTRIES) {
            byUrl.set(entry.url.replace(/\/$/, ""), entry);
        }
        let llmsSnippet;
        try {
            const resp = await fetch(`${MUSIC_BASE_URL}/llms.txt`, {
                headers: { Accept: "text/plain, */*" },
                signal: AbortSignal.timeout(8_000),
            });
            if (resp.ok) {
                const text = await resp.text();
                llmsSnippet = text.slice(0, 4000);
                for (const parsed of parseLlmsLinks(text)) {
                    const key = parsed.url.replace(/\/$/, "");
                    if (!byUrl.has(key)) {
                        byUrl.set(key, parsed);
                    }
                }
            }
        }
        catch {
            // keep canonical entries
        }
        musicCache = {
            fetchedAt: Date.now(),
            entries: [...byUrl.values()],
            llmsSnippet,
        };
        return musicCache;
    })();
    if (!force) {
        inflightMusicFetch = run.finally(() => {
            inflightMusicFetch = null;
        });
        return inflightMusicFetch;
    }
    return run;
}
export async function musicRoutes(server) {
    server.addHook("onSend", async (_req, reply) => {
        if (!reply.getHeader("Cache-Control")) {
            reply.header("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
        }
    });
    server.get("/catalog", async (request, reply) => {
        try {
            const query = (request.query ?? {});
            const { entries, fetchedAt } = await fetchLiveMusicCatalog(false);
            let filtered = entries;
            if (query.category?.trim()) {
                const target = query.category.trim().toLowerCase();
                filtered = filtered.filter((e) => e.category.toLowerCase() === target);
            }
            if (query.q?.trim()) {
                const needle = query.q.trim().toLowerCase();
                filtered = filtered.filter((e) => `${e.title} ${e.description} ${e.category} ${e.tags.join(" ")}`
                    .toLowerCase()
                    .includes(needle));
            }
            return {
                source: "music-live",
                baseUrl: MUSIC_BASE_URL,
                total: entries.length,
                count: filtered.length,
                fetchedAt: new Date(fetchedAt).toISOString(),
                entries: filtered,
            };
        }
        catch (err) {
            request.log?.error?.({ err }, "music.catalog.error");
            reply.code(503);
            return {
                error: "music_catalog_unavailable",
                message: "Music catalog temporarily unavailable.",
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
            musicCache = null;
            const fresh = await fetchLiveMusicCatalog(true);
            reply.header("Cache-Control", "no-store");
            return {
                ok: true,
                via: auth.via,
                totalEntries: fresh.entries.length,
                fetchedAt: new Date(fresh.fetchedAt).toISOString(),
            };
        }
        catch (err) {
            request.log?.error?.({ err }, "music.revalidate.error");
            reply.code(503);
            return {
                error: "music_revalidate_failed",
                message: "Music catalog revalidation failed.",
            };
        }
    });
}
//# sourceMappingURL=music.js.map