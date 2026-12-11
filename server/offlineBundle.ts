import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const STUDIO_ASSET_FILES = [
  "halifax-harbor.jpg",
  "atlantic-sonar.jpg",
  "tharp-maps.jpg",
  "abyssal-ridge.jpg",
];

function findLatestSourceMtime(dir: string): number {
  let latest = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      latest = Math.max(latest, findLatestSourceMtime(full));
    } else if (entry.isFile()) {
      latest = Math.max(latest, fs.statSync(full).mtimeMs);
    }
  }
  return latest;
}

function getCompactStudioAssetDataUri(fileName: string): string | null {
  const srcPath = path.resolve(process.cwd(), "public/studio-assets", fileName);
  if (!fs.existsSync(srcPath)) return null;

  const cacheDir = path.resolve(process.cwd(), ".reel-engine-data/cache/offline-assets");
  fs.mkdirSync(cacheDir, { recursive: true });
  const cachedPath = path.join(cacheDir, fileName);

  try {
    const srcMtime = fs.statSync(srcPath).mtimeMs;
    const needCompress =
      !fs.existsSync(cachedPath) || fs.statSync(cachedPath).mtimeMs < srcMtime;
    if (needCompress) {
      execFileSync(
        "ffmpeg",
        [
          "-y",
          "-v",
          "error",
          "-i",
          srcPath,
          "-vf",
          "scale='min(1280,iw)':-2",
          "-q:v",
          "5",
          cachedPath,
        ],
        { timeout: 15000 }
      );
    }
    const buf = fs.readFileSync(cachedPath);
    return `data:image/jpeg;base64,${buf.toString("base64")}`;
  } catch {
    const buf = fs.readFileSync(srcPath);
    return `data:image/jpeg;base64,${buf.toString("base64")}`;
  }
}

export function buildSelfContainedOfflineHtml(forceRebuild = false): string {
  const rootDir = process.cwd();
  const distDir = path.resolve(rootDir, "dist");
  const distIndexPath = path.join(distDir, "index.html");
  const offlineOutPath = path.join(distDir, "reel-engine-offline.html");

  const srcMtime = Math.max(
    findLatestSourceMtime(path.resolve(rootDir, "src")),
    fs.existsSync(path.resolve(rootDir, "index.html"))
      ? fs.statSync(path.resolve(rootDir, "index.html")).mtimeMs
      : 0
  );

  const distStale =
    forceRebuild ||
    !fs.existsSync(distIndexPath) ||
    fs.statSync(distIndexPath).mtimeMs < srcMtime;

  if (distStale) {
    execFileSync("npm", ["run", "build"], {
      cwd: rootDir,
      stdio: "pipe",
      timeout: 60000,
    });
  }

  if (
    !forceRebuild &&
    fs.existsSync(offlineOutPath) &&
    fs.statSync(offlineOutPath).mtimeMs >= fs.statSync(distIndexPath).mtimeMs
  ) {
    return fs.readFileSync(offlineOutPath, "utf8");
  }

  const indexHtml = fs.readFileSync(distIndexPath, "utf8");
  const assetsDir = path.join(distDir, "assets");
  const assetFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];
  const cssFile = assetFiles.find((f) => f.endsWith(".css"));
  const jsFile = assetFiles.find((f) => f.endsWith(".js"));

  if (!jsFile) {
    throw new Error("Compiled client JS bundle missing in dist/assets.");
  }

  const cssContent = cssFile
    ? fs.readFileSync(path.join(assetsDir, cssFile), "utf8")
    : "";
  let jsContent = fs.readFileSync(path.join(assetsDir, jsFile), "utf8");

  // Inline studio archival sample images as self-contained data URIs
  for (const name of STUDIO_ASSET_FILES) {
    const dataUri = getCompactStudioAssetDataUri(name);
    if (dataUri) {
      jsContent = jsContent.split(`/studio-assets/${name}`).join(dataUri);
    }
  }

  // Prevent premature </script> termination when embedded inline
  const safeJs = jsContent.replace(/<\/script/gi, "<\\/script");
  const safeCss = cssContent.replace(/<\/style/gi, "<\\/style");

  // Strip Vite external asset tags and inject inline offline styles/scripts
  let html = indexHtml
    .replace(/<link[^>]+rel=["']stylesheet["'][^>]*>/gi, "")
    .replace(/<script[^>]+src=["'][^"']*\/assets\/[^"']+["'][^>]*><\/script>/gi, "")
    .replace(/<script[^>]+src=["'][^"']*_aistudio-iframe\.js[^"']*["'][^>]*><\/script>/gi, "");

  html = html.replace(
    "</head>",
    `  <script>window.__REEL_ENGINE_OFFLINE__ = true;</script>\n  <style>${safeCss}</style>\n</head>`
  );

  html = html.replace(
    "</body>",
    `  <script type="module">${safeJs}</script>\n</body>`
  );

  fs.writeFileSync(offlineOutPath, html, "utf8");
  return html;
}
