import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { MediaItem } from "../src/types/studio.ts";
import { ARTIFACTS_DIR, CACHE_DIR, ensureDataDirs, UPLOADS_DIR } from "./libraryDb.ts";

const USER_AGENT = "ReelEngineStudio/1.0 (https://localhost; media-scout)";

async function searchWikimedia(query: string): Promise<MediaItem[]> {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
    query
  )}&gsrlimit=12&prop=imageinfo&iiprop=url|extmetadata|size|mime&iiurlwidth=1600&format=json`;
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as any;
  const pages = Object.values(data?.query?.pages || {}) as Array<any>;
  const results: MediaItem[] = [];

  for (const page of pages) {
    const info = page?.imageinfo?.[0];
    if (!info) continue;
    const mime: string = info.mime || "";
    if (
      !mime.startsWith("image/jpeg") &&
      !mime.startsWith("image/png") &&
      !mime.startsWith("image/webp")
    ) {
      continue;
    }
    const width = Number(info.width || 0);
    const height = Number(info.height || 0);
    if (width > 0 && width < 480) continue;

    const license = String(
      info.extmetadata?.LicenseShortName?.value || "Wikimedia Commons"
    )
      .replace(/<[^>]+>/g, "")
      .trim();
    if (/\bnc\b|non-?commercial/i.test(license)) continue;

    const artist = String(
      info.extmetadata?.Artist?.value || "Wikimedia Commons Contributor"
    )
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 64);

    const imageUrl = info.thumburl || info.url;
    if (!imageUrl) continue;

    results.push({
      id: `wm-${page.pageid}`,
      url: imageUrl,
      title: String(page.title || "")
        .replace(/^File:/, "")
        .replace(/\.[^.]+$/, ""),
      kind: "image",
      source: "wikimedia",
      attribution: `${artist || "Wikimedia Commons"} · ${license}`,
      license,
      width,
      height,
    });
  }

  // Prefer horizontal landscape photographs/engravings first for 16:9 cinema
  results.sort((a, b) => {
    const aLand = (a.width || 0) >= (a.height || 0) ? 1 : 0;
    const bLand = (b.width || 0) >= (b.height || 0) ? 1 : 0;
    return bLand - aLand;
  });

  return results;
}

async function searchLibraryOfCongress(query: string): Promise<MediaItem[]> {
  const url = `https://www.loc.gov/photos/?q=${encodeURIComponent(
    query
  )}&fo=json&c=10&sp=1`;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as any;
    const rows = Array.isArray(data?.results) ? data.results : [];
    const items: MediaItem[] = [];

    for (const row of rows) {
      const imageUrls: string[] = Array.isArray(row?.image_url) ? row.image_url : [];
      const bestImg =
        imageUrls.find((u) => /\.jpg|#h=/.test(u)) ||
        imageUrls[imageUrls.length - 1];
      if (!bestImg) continue;
      const normalizedUrl = bestImg.startsWith("//")
        ? `https:${bestImg}`
        : bestImg;
      if (!normalizedUrl.startsWith("http")) continue;

      const rights = String(
        row?.rights_information ||
          row?.access_restricted === false
          ? "No known copyright restrictions"
          : "Library of Congress Archive"
      );
      if (/restricted|copyrighted/i.test(rights) && !/no known/i.test(rights)) {
        continue;
      }

      const idHash = crypto
        .createHash("md5")
        .update(String(row?.id || normalizedUrl))
        .digest("hex")
        .slice(0, 10);

      items.push({
        id: `loc-${idHash}`,
        url: normalizedUrl,
        title: String(row?.title || "Library of Congress Plate")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 90),
        kind: "image",
        source: "loc",
        attribution: "Library of Congress Prints & Photographs",
        license: "Public Domain / No Known Restrictions",
      });
    }
    return items;
  } catch {
    return [];
  }
}

function toMediaProxyUrl(remoteUrl: string): string {
  return `/api/media/proxy?url=${encodeURIComponent(remoteUrl)}`;
}

export async function searchCommercialSafeMedia(
  query: string
): Promise<{ results: MediaItem[]; warning?: string }> {
  const trimmed = query.trim();
  if (!trimmed) return { results: [] };

  const [wmRes, locRes] = await Promise.allSettled([
    searchWikimedia(trimmed),
    searchLibraryOfCongress(trimmed),
  ]);

  const wm = wmRes.status === "fulfilled" ? wmRes.value : [];
  const loc = locRes.status === "fulfilled" ? locRes.value : [];

  // Interleave Library of Congress & Wikimedia archival plates so results stay rich and varied
  const combined: MediaItem[] = [];
  const maxLen = Math.max(wm.length, loc.length);
  for (let i = 0; i < maxLen; i++) {
    if (loc[i]) combined.push({ ...loc[i], url: toMediaProxyUrl(loc[i].url) });
    if (wm[i]) combined.push({ ...wm[i], url: toMediaProxyUrl(wm[i].url) });
  }

  return {
    results: combined.slice(0, 15),
    warning:
      combined.length === 0
        ? "No matching public-domain frames found for that phrase. Try broader historical nouns or places."
        : undefined,
  };
}

export async function materializeMediaFile(rawUrl: string): Promise<string> {
  ensureDataDirs();
  if (!rawUrl) {
    throw new Error("Media URL is empty.");
  }

  // Unwrap local /api/media/proxy?url=...
  if (rawUrl.startsWith("/api/media/proxy")) {
    const idx = rawUrl.indexOf("?");
    if (idx !== -1) {
      const params = new URLSearchParams(rawUrl.slice(idx + 1));
      const innerUrl = params.get("url");
      if (innerUrl) {
        return materializeMediaFile(innerUrl);
      }
    }
  }

  // Handle local /studio-assets/...
  if (rawUrl.startsWith("/studio-assets/")) {
    const localPath = path.resolve(
      process.cwd(),
      "public",
      rawUrl.replace(/^\/+/, "")
    );
    if (fs.existsSync(localPath)) return localPath;
  }

  // Handle /api/artifacts/...
  if (rawUrl.startsWith("/api/artifacts/")) {
    const fname = decodeURIComponent(path.basename(rawUrl.split("?")[0]));
    for (const dir of [ARTIFACTS_DIR, UPLOADS_DIR, CACHE_DIR]) {
      const candidate = path.join(dir, fname);
      if (fs.existsSync(candidate)) return candidate;
    }
  }

  // Handle data URLs
  if (rawUrl.startsWith("data:")) {
    const m = rawUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!m) throw new Error("Invalid data URL.");
    const ext = m[1].includes("png")
      ? ".png"
      : m[1].includes("webp")
      ? ".webp"
      : m[1].includes("wav")
      ? ".wav"
      : m[1].includes("mp3") || m[1].includes("mpeg")
      ? ".mp3"
      : ".jpg";
    const hash = crypto.createHash("sha1").update(rawUrl.slice(0, 512)).digest("hex");
    const target = path.join(CACHE_DIR, `data-${hash}${ext}`);
    if (!fs.existsSync(target)) {
      fs.writeFileSync(target, Buffer.from(m[2], "base64"));
    }
    return target;
  }

  // Remote HTTP/HTTPS URL -> download & cache cleanly
  if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
    const hash = crypto.createHash("sha1").update(rawUrl).digest("hex");
    const existing = fs
      .readdirSync(CACHE_DIR)
      .find((f) => f.startsWith(`dl-${hash}`));
    if (existing) {
      return path.join(CACHE_DIR, existing);
    }

    const res = await fetch(rawUrl, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch media asset (${res.status}): ${rawUrl}`);
    }
    const contentType = res.headers.get("content-type") || "";
    const urlPathExt = path.extname(new URL(rawUrl).pathname).toLowerCase();
    const ext = contentType.includes("png")
      ? ".png"
      : contentType.includes("webp")
      ? ".webp"
      : contentType.includes("mp4")
      ? ".mp4"
      : contentType.includes("wav")
      ? ".wav"
      : contentType.includes("mpeg")
      ? ".mp3"
      : [".jpg", ".jpeg", ".png", ".webp", ".mp4", ".wav", ".mp3"].includes(urlPathExt)
      ? urlPathExt
      : ".jpg";
    const dest = path.join(CACHE_DIR, `dl-${hash}${ext}`);
    const arrayBuf = await res.arrayBuffer();
    fs.writeFileSync(dest, Buffer.from(arrayBuf));
    return dest;
  }

  throw new Error(`Unsupported media URL: ${rawUrl}`);
}
