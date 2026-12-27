import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/** Save settings in .env.local on this computer, and use them straight away. */
export async function saveEnv(values: Record<string, string>) {
  const file = path.join(process.cwd(), ".env.local");
  let text = await readFile(file, "utf8").catch(() => "");
  for (const [name, value] of Object.entries(values)) {
    const line = `${name}=${value}`,
      old = new RegExp(`^${name}=.*$`, "m");
    text = old.test(text)
      ? text.replace(old, () => line)
      : `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`;
    process.env[name] = value;
  }
  await writeFile(file, text, { mode: 0o600 });
}
