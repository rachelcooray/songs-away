// Plays the whole demo by itself, with the real app inside each phone. Only for filming.
// The app's saved choices, location and clock are kept separate here, so filming never changes or shows yours.
const $ = (s, at = document) => at.querySelector(s),
  sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CAFE = "http://127.0.0.1:3100",
  stage = $("#stage"),
  message = $("#message");
const fit = () => stage.style.setProperty("--fit", Math.min(innerWidth / 1920, innerHeight / 1080));
fit();
addEventListener("resize", fit);
$("#credits").textContent =
  "Music by Tanner Helland, CC BY 4.0. Portraits: ToonHead by Johan Melin, CC BY 4.0. Map by OpenFreeMap © OpenMapTiles, data from OpenStreetMap. Routes by openrouteservice.";

for (const [who, name] of [
  ["rachel", "Rachel"],
  ["maya", "Maya"],
]) {
  const d = $(`#${who}`);
  d.prepend($("#phone").content.cloneNode(true));
  $("iframe", d).title = `Songs Away on ${name}'s phone`;
  const friend = who === "rachel" ? "Maya" : "Rachel";
  $(".texts header img", d).src = `/demo/${friend.toLowerCase()}.svg`;
  $(".texts header b", d).textContent = friend;
}

let stopped = false,
  shared = null,
  sound = null,
  ahead = 0; // ahead: seconds the walk has been sped up by
const memory = {
  rachel: { songsaway: JSON.stringify({ name: "Rachel" }) },
  maya: { songsaway: JSON.stringify({ welcomed: true }) },
};

/** Where the two phones are in the story. Public places, never where you really are. */
const SPOTS = {
  rachel: { latitude: 6.9116, longitude: 79.8639 },
  maya: { latitude: 6.9013, longitude: 79.8737 },
};

/** Prepare a phone's page before the app starts in it. */
function prepare(who) {
  const w = $(`#${who} iframe`).contentWindow;
  if (!w || w.__film || w.location.href === "about:blank") return;
  w.__film = true;
  w.document.addEventListener("DOMContentLoaded", () => {
    const s = w.document.createElement("style");
    s.textContent = "nextjs-portal { display: none !important; } .tags li[data-real] { filter: blur(5px); }";
    w.document.head.append(s);
    // Real cafés didn't agree to be in a video, so their names are blurred here. The app itself shows them.
    new w.MutationObserver(() =>
      w.document.querySelectorAll(".tags li:not([data-real])").forEach((li) => {
        if (!/Tinleaf/.test(li.textContent)) li.dataset.real = "";
      }),
    ).observe(w.document, { childList: true, subtree: true });
  }); // No developer badges in the film.
  const kept = memory[who],
    proto = w.Storage.prototype,
    real = proto.getItem;
  proto.getItem = function (k) {
    return Object.hasOwn(kept, k) ? kept[k] : /^nsweb-byok/.test(k) ? real.call(this, k) : null;
  }; // The agents still use your AI, read by the app itself.
  proto.setItem = (k, v) => {
    kept[k] = String(v);
  };
  proto.removeItem = (k) => {
    delete kept[k];
  };
  proto.clear = () => {
    for (const k of Object.keys(kept)) delete kept[k];
  };
  const no = (_, fail) => {
    setTimeout(() => fail?.({ code: 1 }), 50);
    return 1;
  };
  Object.defineProperty(w.navigator, "geolocation", {
    value: {
      getCurrentPosition: (yes) => setTimeout(() => yes({ coords: { ...SPOTS[who], accuracy: 10 } }), 300),
      watchPosition: no,
      clearWatch() {},
    },
    configurable: true,
  });
  Object.defineProperty(w.navigator, "permissions", {
    value: { query: async () => ({ state: "prompt" }) },
    configurable: true,
  });
  Object.defineProperty(w.navigator, "share", {
    value: async (what) => {
      shared = what;
    },
    configurable: true,
  });
  const every = w.setInterval.bind(w);
  w.setInterval = (f, ms, ...a) => every(f, ms === 4000 ? 1200 : ms, ...a);
  if (who === "rachel") {
    const now = w.Date.now.bind(w.Date);
    w.Date.now = () => now() + ahead * 1000;
    const Real = w.Audio;
    w.Audio = function () {
      sound = new Real();
      sound.volume = 0.5;
      return sound;
    };
  }
}
setInterval(() => {
  if (scrollX || scrollY) scrollTo(0, 0);
  prepare("rachel");
  prepare("maya");
}, 1);

const doc = (who) => $(`#${who} iframe`).contentDocument;
// Waiting for an AI, a page or the map isn't part of the film: the recording pauses until something happens.
// The music pauses with it, so the songs don't jump.
let recorder = null,
  began = 0,
  walking = false;

async function until(find, what, ms, patience, changed = () => 0) {
  let quiet = performance.now(),
    idle = 0,
    last = changed(),
    got = null;
  const resume = () => {
    if (!idle) return;
    began += performance.now() - idle;
    idle = 0;
    if (walking) sound?.play().catch(() => {});
    if (recorder?.state === "paused") recorder.resume();
  };
  try {
    for (const end = performance.now() + ms; performance.now() < end; await sleep(60)) {
      if (stopped) throw new Error("Stopped");
      try {
        got = await find();
      } catch {
        /* still loading */
      }
      const now = changed();
      if (got) return got;
      if (now !== last) {
        last = now;
        quiet = performance.now();
        resume();
      } else if (!idle && performance.now() - quiet > patience) {
        idle = performance.now();
        if (walking) sound?.pause();
        if (recorder?.state === "recording") recorder.pause();
      }
    }
  } finally {
    resume();
  }
  throw new Error(`Got stuck waiting for ${what}.`);
}

const wait = (find, what, ms = 25_000) => until(find, what, ms, 500);
const thinking = (find, what, changed) => until(find, what, 300_000, 1500, changed);
const shows = (el) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

const pick = (who, sel, text) =>
  [...doc(who).querySelectorAll(sel)]
    .filter((el) => shows(el) && !el.disabled && (!text || el.textContent.includes(text)))
    .pop();

function dot(who, x, y) {
  const el = $(`#${who} .tap`),
    scale = who === "cafe" ? 1.25 : 1.0795,
    [left, top] = who === "cafe" ? [0, 52] : [11, 61];
  el.style.left = `${left + x * scale}px`;
  el.style.top = `${top + y * scale}px`;
  el.classList.remove("on");
  void el.offsetWidth;
  el.classList.add("on");
}

async function tap(who, sel, text) {
  const el = await wait(() => pick(who, sel, text), `“${text ?? sel}”`);
  el.scrollIntoView({ block: "nearest" });
  await sleep(120);
  const r = el.getBoundingClientRect();
  dot(who, r.left + r.width / 2, r.top + r.height / 2);
  await sleep(340);
  el.click();
  await sleep(260);
}

async function type(who, sel, text, each = 55) {
  const el = await wait(() => pick(who, sel), sel),
    set = Object.getOwnPropertyDescriptor(
      el.ownerDocument.defaultView.HTMLInputElement.prototype,
      "value",
    ).set;
  for (let i = 1; i <= text.length; i++) {
    set.call(el, text.slice(0, i));
    el.dispatchEvent(new el.ownerDocument.defaultView.Event("input", { bubbles: true }));
    el.scrollLeft = 1e4;
    await sleep(each);
  }
}

let asked = 0;
const answers = new Map();
addEventListener("message", (e) => {
  if (e.origin === CAFE && e.data?.film) {
    answers.get(e.data.id)?.(e.data);
    answers.delete(e.data.id);
  }
});

const cafe = (op, sel) =>
  new Promise((done) => {
    const id = ++asked;
    answers.set(id, done);
    $("#cafe iframe").contentWindow.postMessage({ film: true, id, op, sel }, CAFE);
    setTimeout(() => done({}), 1500);
  });
const cafeUntil = (sel, text, ms = 20_000) =>
  until(async () => (await cafe("look", sel)).text?.includes(text), `the café to show “${text}”`, ms, 500);

async function cafeTap(sel) {
  const r = await cafe("look", sel);
  dot("cafe", r.x, r.y);
  await sleep(340);
  await cafe("click", sel);
  await sleep(260);
}

const there = () => /Right on time/.test(pick("rachel", ".away h1")?.textContent ?? "");
const walkLeft = () => {
  const trip = JSON.parse(memory.rachel.trip),
    begun = +memory.rachel.start;
  return trip.route.seconds - ($("#rachel iframe").contentWindow.Date.now() - begun) / 1000;
};

/** Speed up the walk: the clock and the song move on together. */
async function hurry(rate, until) {
  $(".fast").hidden = false;
  const loud = sound?.volume ?? 0.5;
  let last = performance.now(),
    owed = 0,
    ended = ""; // owed: seconds of music still to skip
  for (let extra = 0; !until() || (owed > 2 && extra++ < 30);) {
    const done = until();
    if (stopped) throw new Error("Stopped");
    await sleep(100);
    const now = performance.now(),
      more = done ? 0 : ((now - last) / 1000) * (rate - 1);
    last = now;
    ahead += more;
    if (sound) {
      sound.volume = 0.12;
      owed += more;
      if (ended && sound.src !== ended) ended = "";
      if (ended || !sound.duration) continue;
      const room = sound.duration - sound.currentTime;
      if (owed >= room) {
        owed -= room;
        ended = sound.src;
        sound.currentTime = sound.duration - 0.02;
      } else {
        sound.currentTime += owed;
        owed = 0;
      }
    }
  }
  $(".fast").hidden = true;
  if (sound) sound.volume = loud;
}

async function buzz(who, from, text, stay = 3600) {
  const n = $(`#${who} .note-in`);
  $("i", n).style.background =
    `url(/demo/${from.toLowerCase()}.svg) center / cover ${from === "Maya" ? "#ffd9b8" : "#bcd9f5"}`;
  $("b", n).textContent = from;
  $("small", n).textContent = text;
  n.classList.remove("up");
  n.hidden = false;
  await sleep(stay);
  return n;
}

const hush = async (n) => {
  n.classList.add("up");
  await sleep(380);
  n.hidden = true;
};

async function open(who, n) {
  const r = n.getBoundingClientRect(),
    p = $(`#${who} .screen`).getBoundingClientRect(),
    k = p.width / 390;
  dot(who, (r.left + r.width / 2 - p.left) / k, (r.top + r.height / 2 - p.top) / k);
  await sleep(380);
  $(`#${who} .lock`).classList.add("gone");
  await hush(n);
}

/** One text, on both phones at once. */
function text(from, words, link = "") {
  for (const who of ["rachel", "maya"]) {
    const li = document.createElement("li");
    li.textContent = words;
    li.className = who === from ? "mine" : "";
    if (link) li.append(Object.assign(document.createElement("small"), { textContent: link }));
    $(`#${who} .texts ol`).append(li);
  }
}

const CHAT = [
  ["maya", "omg it's been AGES 😭"],
  ["rachel", "i know!! coffee today? ☕"],
  ["maya", "yes!! but you're so far from me"],
  ["rachel", "somewhere in the middle?"],
  ["maya", "we say that every time 😂"],
  ["rachel", "leave it to our agents 😌"],
];

/** Dim everything except one thing, and say what it is. */
async function spotlight(who, sel, title, text, ms) {
  const box = who === "cafe" ? null : await wait(() => pick(who, sel), sel),
    ring = $("#ring"),
    place = async () => {
      const f = $(`#${who} .screen`).getBoundingClientRect(),
        s = stage.getBoundingClientRect(),
        k = s.width / 1920;
      let r;
      if (box) {
        const b = box.getBoundingClientRect(),
          z = f.width / 390;
        r = { x: f.left + b.left * z, y: f.top + b.top * z, w: b.width * z, h: b.height * z };
      } else {
        const b = await cafe("look", sel),
          z = f.width / 640;
        r = { x: f.left + (b.x - b.w / 2) * z, y: f.top + (b.y - b.h / 2) * z, w: b.w * z, h: b.h * z };
      }
      const top = Math.max(r.y, f.top),
        bottom = Math.min(r.y + r.h, f.bottom);
      Object.assign(ring.style, {
        left: `${(r.x - s.left) / k - 12}px`,
        top: `${(top - s.top) / k - 12}px`,
        width: `${r.w / k + 24}px`,
        height: `${(bottom - top) / k + 24}px`,
      });
    };
  await place();
  ring.classList.add("on");
  say(title, text, true);
  for (const end = performance.now() + ms; performance.now() < end; await sleep(120)) await place();
  ring.classList.remove("on");
  say();
}

const marks = (window.filmMarks = []);

function say(title, text = "", dark = false) {
  if (title) marks.push([Math.round((performance.now() - began) / 1000), title]);
  const c = $("#callout");
  if (title) {
    $("h2", c).textContent = title;
    $("p", c).textContent = text;
  }
  c.classList.toggle("dark", dark);
  c.classList.toggle("on", !!title);
}

const used = [];

async function film() {
  began = performance.now();
  const show = (what) => {
    marks.push([Math.round((performance.now() - began) / 1000), `[${what}]`]);
    stage.dataset.show = what;
  };
  // Two friends, one coffee
  show("chat");
  await sleep(900);
  for (const [from, words] of CHAT) {
    text(from, words);
    await sleep(1150);
  }
  await sleep(500);
  show("solo");
  await sleep(500);
  $("#rachel .texts").classList.add("gone");
  await sleep(1500);
  await tap("rachel", "button", "Get Started");
  await sleep(300);
  await tap("rachel", ".where button", "Use My Location");
  await sleep(500);
  await tap("rachel", ".tabs a", "Guide");
  await type("rachel", ".ask-bar input", "I'm meeting Maya for coffee near Independence Square", 38);
  await sleep(200);
  await tap("rachel", "[aria-label='Send message']");
  await thinking(() => pick("rachel", ".trip-card", "Open Invite"), "the invite");
  used.push(!!pick("rachel", ".bubble.guide[data-ai]"));
  await sleep(900);
  await tap("rachel", ".trip-card", "Open Invite");
  shared = null;
  await tap("rachel", "button", "Send Invite");
  await wait(() => shared, "the invite link");
  // Two agents, on two phones
  $("#maya iframe").src = shared.url;
  show("duo");
  await sleep(900);
  text("rachel", shared.text, "Open in Songs Away");
  await sleep(1900);
  {
    const b = $("#maya .texts li:last-child small").getBoundingClientRect(),
      p = $("#maya .screen").getBoundingClientRect(),
      k = p.width / 390;
    dot("maya", (b.left + b.width / 2 - p.left) / k, (b.top + b.height / 2 - p.top) / k);
  }
  await sleep(380);
  $("#maya .lock").classList.add("gone");
  $("#maya .texts").classList.add("gone");
  await sleep(400);
  await type("maya", ".meet-form input", "Maya", 70);
  await sleep(300);
  await tap("maya", "button.button", "Let Our Agents Agree");
  const lines = () =>
    (doc("rachel")?.querySelectorAll(".talk .bubble:not(.thinking)").length ?? 0) * 100 +
    (doc("maya")?.querySelectorAll(".talk .bubble:not(.thinking)").length ?? 0);
  say("Two agents, two phones", "Each one knows only where its own person is.");
  await thinking(
    () => pick("rachel", ".bubble[data-type='answer']") && pick("maya", ".bubble[data-type='answer']"),
    "the first answer",
    lines,
  );
  await sleep(1400);
  say();
  await spotlight(
    "rachel",
    ".shared",
    "They find the middle without sharing locations",
    "Each agent only says which cafés are a short enough walk.",
    4000,
  );
  await thinking(
    () => pick("rachel", ".talk .card") && pick("maya", ".talk .card"),
    "the agents to agree",
    lines,
  );
  used.push(
    /your AI/.test(doc("rachel").querySelector(".talk header p").textContent),
    /your AI/.test(doc("maya").querySelector(".talk header p").textContent),
  );
  await sleep(500);
  await spotlight(
    "rachel",
    ".talk .card",
    "Meeting in the middle",
    "The first café that's a short walk for both of them.",
    2300,
  );
  // A third agent, on another website
  show("side");
  await tap("rachel", ".button", "Get My Route");
  await wait(() => pick("rachel", ".bars i"), "the route");
  await sleep(900);
  say(
    `${pick("rachel", "h1", "min").textContent}`,
    "Every colour on the route is a song. The last one ends as she arrives.",
  );
  await sleep(3500);
  say();
  await tap("rachel", ".coffee");
  await thinking(() => pick("rachel", ".consent"), "the Ask card");
  await sleep(700);
  await spotlight(
    "rachel",
    ".consent",
    "A third agent, on another website",
    "This is everything the café is told. Rachel decides.",
    4400,
  );
  await tap("rachel", ".consent button", "Ask");
  const order = await thinking(() => pick("rachel", "a.trip-card"), "the café's answer");
  used.push(!!pick("rachel", ".bubble.guide[data-ai]"));
  await sleep(1200);
  order.scrollIntoView({ block: "nearest" });
  {
    const r = order.getBoundingClientRect();
    dot("rachel", r.right - 40, r.top + r.height / 2);
  }
  $("#cafe iframe").src = `${order.href}&film=1`;
  await sleep(400);
  show("cafe");
  await cafeUntil("#order-title", "white");
  await sleep(1300);
  await cafeTap("#order-yes");
  await cafeUntil("#ticket", "min away");
  await sleep(500);
  await spotlight(
    "cafe",
    "#ticket",
    "The café sees minutes, not places",
    "So it knows when to start, but not her name or where she is.",
    3600,
  );
  // The walk
  await tap("rachel", ".trip-card", "View Trip");
  await sleep(900);
  await tap("rachel", "button.start");
  walking = true;
  await wait(() => pick("rachel", ".away h1"), "the walk");
  await sleep(1500);
  await hurry(110, () => walkLeft() < 500);
  $("#maya .lock").classList.remove("gone");
  show("duo");
  await hush(await buzz("rachel", "Maya", "where are you?? 👀", 1800));
  await tap("rachel", "[aria-label='Send to a friend']");
  await sleep(200);
  await tap("rachel", "dialog .button", "Make my link");
  shared = null;
  await sleep(100);
  await tap("rachel", "dialog .button", "Send");
  await wait(() => shared, "the message");
  $("#maya iframe").src = shared.url;
  await open("maya", await buzz("maya", "Rachel", shared.text, 1500));
  await wait(() => pick("maya", ".friend-head h1"), "Maya's page");
  await sleep(1300);
  // Plans change, and all three agents move together
  await tap("maya", ".late-row button", "5 min");
  await wait(() => pick("rachel", ".late"), "the offer");
  await sleep(500);
  await spotlight(
    "rachel",
    ".late",
    "Plans change. So does the walk.",
    "Maya's late, so Rachel is offered a longer way. She decides.",
    3400,
  );
  const before = walkLeft();
  await tap("rachel", ".late button", "Long Way");
  await wait(() => !pick("rachel", ".late"), "the longer walk", 60_000);
  if (walkLeft() < before + 60) throw new Error("No longer way was found.");
  show("three");
  await cafeUntil("#ticket", `${Math.round(walkLeft() / 60)} min`).catch(() => {});
  await sleep(2600);
  // Right on time
  await hurry(150, () => walkLeft() < 235);
  await hurry(8, () => walkLeft() < 215);
  await cafeUntil("#ticket", "Making it now");
  await sleep(2200);
  await hurry(75, () => there() || walkLeft() <= 0.5);
  await cafeUntil("#ticket", "Ready");
  await wait(() => /here/.test(doc("maya").querySelector("h1")?.textContent ?? ""), "Rachel's arrival");
  await sleep(3400);
  if (sound)
    for (let v = sound.volume; v > 0.02; v -= 0.02) {
      sound.volume = v;
      await sleep(35);
    }
  show("end");
  await sleep(4000);
  sound?.pause();
}

const typeFor = () =>
  ["video/mp4;codecs=avc1.640033,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find(
    (t) => MediaRecorder.isTypeSupported(t),
  );

/** Saves to Downloads. */
const save = (blob, name) =>
  Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(blob),
    download: `${name}.${blob.type.includes("mp4") ? "mp4" : "webm"}`,
  }).click();

function capture(stream) {
  const type = typeFor(),
    parts = [],
    r = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 16_000_000 });
  r.ondataavailable = (e) => parts.push(e.data);
  r.done = new Promise((ok) => {
    r.onstop = () => ok(new Blob(parts, { type }));
  });
  r.start(1000);
  return r;
}

async function startRecording() {
  const tab = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 60, cursor: "never" },
    audio: true,
    preferCurrentTab: true,
    selfBrowserSurface: "include",
  });
  // Record only the film itself, so nothing the browser draws over the page (a border, a label, the pointer) ends up in it.
  const track = tab.getVideoTracks()[0];
  window.clean = false;
  if (window.RestrictionTarget && track.restrictTo) {
    try {
      await track.restrictTo(await RestrictionTarget.fromElement(stage));
      window.clean = true;
    } catch (e) {
      console.warn("The whole tab will be recorded.", e);
    }
  }
  recorder = capture(tab);
  recorder.done.then(() => tab.getTracks().forEach((t) => t.stop()));
  tab.getVideoTracks()[0].onended = () => {
    if (recorder.state !== "inactive") {
      stopped = true;
      recorder.stop();
    }
  };
}

async function run(record) {
  try {
    if (record) await startRecording();
  } catch {
    message.textContent = "Recording didn't start. Press Record again and choose this tab.";
    return;
  }
  $("#controls").hidden = true;
  await sleep(record ? 1200 : 200);
  let result;
  const start = performance.now();
  try {
    await film();
    result = `${used.every(Boolean) ? "Every agent used a real AI." : `Real AI in ${used.filter(Boolean).length} of ${used.length} agent steps. The rest used simple rules, so film it again before you submit.`} The film lasts about ${Math.round((performance.now() - Math.max(start, began)) / 1000)} seconds.`;
  } catch (e) {
    result = `${e.message} Reload the page to try again.`;
    console.error(e);
  }
  if (recorder && recorder.state !== "inactive") {
    if (recorder.state === "paused") recorder.resume();
    recorder.stop();
    const blob = await recorder.done;
    save(blob, "songs-away-film");
    const v = $("#film");
    v.src = URL.createObjectURL(blob);
    v.hidden = false;
    $("#speak").hidden = false;
    result += " It's saved in Downloads.";
  }
  message.textContent = result;
  $("#play").textContent = "Start Again";
  $("#play").disabled = false;
  $("#play").onclick = () => location.reload();
  $("#record").hidden = true;
  $("#controls").hidden = false;
  window.filmDone = result;
}

/** Plays the film while you talk, and saves it with your voice. Do it as many times as you like. */
$("#speak").onclick = async () => {
  const v = $("#film"),
    button = $("#speak");
  try {
    const mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: true },
      }),
      mix = new AudioContext(),
      out = mix.createMediaStreamDestination(),
      music = mix.createGain();
    v.pause();
    v.currentTime = 0;
    v.muted = false;
    const picture = v.captureStream();
    music.gain.value = 0.35;
    if (picture.getAudioTracks().length)
      mix.createMediaStreamSource(new MediaStream(picture.getAudioTracks())).connect(music).connect(out);
    mix.createMediaStreamSource(mic).connect(out);
    v.volume = 0.15;
    button.disabled = true;
    for (let n = 3; n; n--) {
      message.textContent = `Start talking in ${n}…`;
      await sleep(1000);
    }
    const r = capture(new MediaStream([...picture.getVideoTracks(), ...out.stream.getAudioTracks()]));
    message.textContent = "Recording your voice.";
    await v.play();
    await new Promise((ok) => {
      v.onended = ok;
    });
    r.stop();
    save(await r.done, "songs-away-demo");
    mic.getTracks().forEach((t) => t.stop());
    mix.close();
    message.textContent = "Saved songs-away-demo in Downloads. You can record your voice again.";
    button.textContent = "Try Again";
  } catch (e) {
    console.error(e);
    message.textContent = "We couldn't use the microphone. Allow it for this page, then try again.";
  }
  button.disabled = false;
};
$("#play").onclick = () => run(false);
$("#record").onclick = () => run(true);
addEventListener("keydown", (e) => {
  if (e.key === "Escape") stopped = true;
});

// Load everything once first, so nothing is slow while filming.
$("#rachel iframe").src = "/welcome";
(async () => {
  await Promise.all(
    ["/", "/guide", "/trip", "/journey", "/t/none", "/talk/none"].map((p) =>
      fetch(p)
        .then((r) => r.text())
        .catch(() => {}),
    ),
  );
  const there = await fetch(`${CAFE}/agent-manifest.json`).then(
    (r) => r.ok,
    () => false,
  );
  if (!there) {
    message.textContent = "Start the café first. In Terminal: cd ~/Downloads/songs-away && npm run cafe";
    setTimeout(() => location.reload(), 4000);
    return;
  }
  await wait(() => pick("rachel", "button", "Get Started"), "the opening screen");
  const { loadTabByokSetup } = await import("/runtime/byok.js"),
    ai = loadTabByokSetup();
  message.textContent =
    ai.key || ai.router
      ? "Ready, with your AI connected. Rehearse first. Press Escape to stop."
      : "Ready, but no AI is connected, so the agents will follow simple rules. Connect one in the Guide first.";
  $("#play").disabled = $("#record").disabled = false;
})().catch((e) => {
  message.textContent = e.message;
});
