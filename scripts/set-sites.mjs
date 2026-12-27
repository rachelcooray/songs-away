// Points Songs Away and the café at their real web addresses, once both are online.
// node scripts/set-sites.mjs https://songs-away.example https://tinleaf-cafe.example
import { readFile, writeFile } from "node:fs/promises";

const clean = (value) => {
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol) || url.pathname !== "/")
    throw new Error("Use a full address with no path, such as https://songs-away.example");
  return url.origin;
};

const [app, cafe] = process.argv.slice(2, 4).map(clean);
if (!app || !cafe || app === cafe)
  throw new Error("Give two different addresses: Songs Away first, then the café.");
const text = (file) => readFile(new URL(`../${file}`, import.meta.url), "utf8");
const oldApp = /SONGS_AWAY = "([^"]+)"/.exec(await text("cafe/site/songs-away.js"))[1],
  oldCafe = /site: "([^"]+)"/.exec(await text("lib/cafe.ts"))[1];
for (const file of [
  "lib/cafe.ts",
  "public/agent-manifest.json",
  "public/songs_away.hocon",
  "public/songs_away.network.json",
  "cafe/site/songs-away.js",
  "cafe/site/agent-manifest.json",
  "cafe/site/tinleaf_cafe.hocon",
  "cafe/site/tinleaf_cafe.network.json",
]) {
  await writeFile(
    new URL(`../${file}`, import.meta.url),
    (await text(file)).replaceAll(oldApp, app).replaceAll(oldCafe, cafe),
  );
  console.log("Updated", file);
}
