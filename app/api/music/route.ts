import { execFile } from "node:child_process";
import type { NextRequest } from "next/server";
import { onThisComputer } from "@/lib/local";

// Talks to the Music app on this Mac. The words from the page are passed as arguments, never as part of the script.
const SCRIPT = `

function run(argv) {
  const [action, value] = argv;
  const M = Application("Music");
  const all = () => M.libraryPlaylists[0].tracks;
  const state = () => {
    let id = "", at = 0, on = false;
    try { on = String(M.playerState()) === "playing"; at = M.playerPosition() || 0; id = M.currentTrack.persistentID(); } catch (e) {}
    return { id, at, on };
  };
  if (action === "library") {
    const t = all();
    const [id, title, artist, seconds, kind] = [t.persistentID(), t.name(), t.artist(), t.duration(), t.mediaKind()];
    let cloud = [];
    try { cloud = t.cloudStatus(); } catch (e) {}
    // Downloaded songs start straight away. The others have to stream first, and may not.
    let here = [];
    try { here = M.libraryPlaylists[0].fileTracks.persistentID(); } catch (e) {}
    const ready = new Set(here);
    const gone = ["no longer available", "removed", "error", "prerelease"];
    return JSON.stringify({ songs: id.map((x, i) => ({ id: x, title: title[i], artist: artist[i], seconds: Math.round(seconds[i] || 0), kind: String(kind[i]), cloud: String(cloud[i]), ready: ready.has(x) })).filter((s) => !gone.includes(s.cloud) && s.title && s.artist && s.seconds >= 60 && s.seconds <= 900 && s.kind === "song") });
  }
  if (action === "check") {
    const get = (f, other) => { try { return f(); } catch (e) { return other; } };
    const app = Application.currentApplication(); app.includeStandardAdditions = true;
    const v = get(() => app.getVolumeSettings(), {});
    return JSON.stringify({ music: get(() => M.soundVolume(), null), musicMuted: get(() => M.mute(), false), mac: v.outputVolume, macMuted: !!v.outputMuted,
      speakers: get(() => M.airplayDevices.whose({ selected: true })().map((d) => ({ name: d.name(), kind: String(d.kind()), volume: d.soundVolume() })), []),
      downloaded: get(() => M.libraryPlaylists[0].fileTracks().filter((t) => get(() => !!t.location(), false)).length, -1), kinds: get(() => { const c = {}; all().class().forEach((k) => { c[k] = (c[k] || 0) + 1; }); return c; }, null), version: get(() => M.version(), "") });
  }
  if (action === "play") {
    const found = all().whose({ persistentID: value })();
    if (!found.length) return JSON.stringify({ error: "missing" });
    found[0].play({ once: true });
  }
  if (action === "resume") M.play();
  if (action === "pause") M.pause();
  if (action === "seek") M.playerPosition = Number(value);
  return JSON.stringify(state());
}`;

const ACTIONS = ["library", "check", "speaker", "play", "resume", "pause", "seek", "state"];

export async function POST(req: NextRequest) {
  if (!onThisComputer(req))
    return Response.json({ error: "Apple Music only connects on your own Mac." }, { status: 403 });
  if (process.platform !== "darwin")
    return Response.json({ error: "This way of connecting Apple Music needs a Mac." }, { status: 400 });
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? ""),
    value = String(body?.value ?? "").slice(0, 40);
  if (
    !ACTIONS.includes(action) ||
    (action === "play" && !/^[0-9A-F]{16}$/.test(value)) ||
    (action === "seek" && !/^\d+(\.\d+)?$/.test(value))
  )
    return Response.json({ error: "That didn't make sense to the Music app." }, { status: 400 });
  // Which speaker this Mac is using, for "I can't hear anything".
  if (action === "speaker")
    return new Promise<Response>((done) =>
      execFile("/usr/sbin/system_profiler", ["SPAudioDataType", "-json"], { timeout: 20_000 }, (_, out) => {
        try {
          const all = JSON.parse(out).SPAudioDataType.flatMap(
            (g: { _items?: Record<string, string>[] }) => g._items ?? [],
          );
          done(
            Response.json({
              using:
                all.find((d: Record<string, string>) => d.coreaudio_default_audio_output_device)?._name ?? "",
              outputs: all
                .filter((d: Record<string, string>) => d.coreaudio_device_output)
                .map((d: Record<string, string>) => d._name),
            }),
          );
        } catch {
          done(Response.json({ error: "Couldn't read your speakers." }, { status: 502 }));
        }
      }),
    );
  return new Promise<Response>((done) => {
    execFile(
      "/usr/bin/osascript",
      ["-l", "JavaScript", "-e", SCRIPT, action, value],
      { timeout: ["library", "check"].includes(action) ? 60_000 : 20_000, maxBuffer: 50_000_000 },
      (error, out, err) => {
        if (error) {
          console.error("music", action, err || error.message);
          const refused = /-1743|not authori[sz]ed|not allowed/i.test(err);
          return done(
            Response.json(
              {
                error: refused
                  ? "Your Mac blocked this. Open System Settings, Privacy & Security, Automation, and turn on Music for Terminal."
                  : "The Music app didn't answer. Open it and try again.",
              },
              { status: 502 },
            ),
          );
        }
        let data;
        try {
          data = JSON.parse(out);
        } catch {
          return done(Response.json({ error: "The Music app didn't answer. Try again." }, { status: 502 }));
        }
        done(
          data.error
            ? Response.json({ error: "That song isn't in your library any more." }, { status: 404 })
            : Response.json(data),
        );
      },
    );
  });
}
