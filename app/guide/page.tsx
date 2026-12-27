"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Chip, { type Tint } from "@/components/Chip";
import Icon, { type IconName } from "@/components/Icon";
import { useStage } from "@/components/MapStage";
import Sheet from "@/components/Sheet";
import Tabs from "@/components/Tabs";
import Where from "@/components/Where";
import { getPlan, getTrip, minutesText, songsText } from "@/lib/client";
import { useArea } from "@/lib/place";
import {
  askOn,
  answerWithoutAI,
  brief,
  askGuide,
  guideActions,
  loadRuntime,
  showOrder,
  startEngine,
  type Consent,
  type Found,
  type Order,
  type Shown,
} from "@/lib/guide";

type Extra = { trip?: Shown; invite?: string; places?: Found[]; order?: Order };
type Message = {
  who: "me" | "guide";
  text: string;
  needsAI?: boolean;
  /** Written by the AI, not by the app's own rules. */
  ai?: boolean;
} & Extra;

const IDEAS: [string, IconName, Tint][] = [
  ["Take me to Independence Square", "place", "teal"],
  ["Find me a coffee shop 10 minutes away", "cup", "orange"],
  ["I want a 20-minute walk that ends back here", "swap", "green"],
  ["Have a flat white ready for me at Tinleaf Café", "clock", "pink"],
  ["I'm meeting a friend for coffee near Independence Square", "people", "indigo"],
];

/** For people far from Colombo: something near them first, and the city's name where it matters. */
const ELSEWHERE: typeof IDEAS = [
  ["Find me something to see nearby", "camera", "teal"],
  ...IDEAS.slice(1, 4),
  ["I'm meeting a friend for coffee near Independence Square, Colombo", "people", "indigo"],
];
const PEEK = 500;
// The conversation stays while you look at the trip and come back.
let saved: { engine: Awaited<ReturnType<typeof startEngine>> | null; messages: Message[] } = {
  engine: null,
  messages: [],
};

type Listener = {
  new (): {
    lang: string;
    interimResults: boolean;
    onresult: (e: { results: { 0: { transcript: string }; isFinal: boolean }[] }) => void;
    onend: () => void;
    onerror: () => void;
    start(): void;
    stop(): void;
  };
};

const listener = () =>
  typeof window === "undefined"
    ? null
    : ((window as unknown as Record<string, Listener>).SpeechRecognition ??
      (window as unknown as Record<string, Listener>).webkitSpeechRecognition ??
      null);

export default function Guide() {
  const router = useRouter(),
    place = useArea(),
    ideas = place.area?.how === "away" ? ELSEWHERE : IDEAS;
  const [ready, setReady] = useState<"loading" | "setup" | "chat">("loading");
  const [messages, setMessages] = useState<Message[]>(saved.messages);
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [notice, setNotice] = useState("");
  const [key, setKey] = useState("");
  const [url, setUrl] = useState("");
  const [model, setModel] = useState("");
  const [open, setOpen] = useState(false);
  const [canOpen, setCanOpen] = useState(false);
  const [canTalk, setCanTalk] = useState(false);
  const [talking, setTalking] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const engine = useRef(saved.engine),
    made = useRef<Extra>({}),
    actions = useRef<ReturnType<typeof guideActions> | null>(null),
    mic = useRef<InstanceType<Listener> | null>(null),
    end = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState<(Consent & { answer: (yes: boolean) => void }) | null>(null);
  const consent = useCallback(
    (ask: Consent) =>
      new Promise<boolean>((done) => {
        setOpen(true);
        setAsking({
          ...ask,
          answer: (yes) => {
            setAsking(null);
            done(yes);
          },
        });
      }),
    [],
  );
  useStage(
    {
      from: shown?.trip.from,
      to: shown?.trip.to,
      points: shown?.trip.route.points,
      songs: shown?.songs,
      bottom: PEEK,
    },
    [shown],
  );

  const begin = useCallback(
    async (setup: { key: string; router: string; model: string }) => {
      // Everyday requests work without an AI.
      if (!setup.key && !setup.router) return setReady("chat");
      try {
        engine.current = saved.engine = await startEngine(setup, consent);
        setReady("chat");
        setNotice("");
      } catch (e) {
        console.error(e);
        setNotice("The guide couldn't start. Check your connection, then try again.");
        setReady("setup");
      }
    },
    [consent],
  );
  useEffect(() => {
    // The AI's tools run this page's own code (public/site-actions.js calls it).
    (globalThis as { songsAwayActions?: object }).songsAwayActions = actions.current = guideActions({
      places: (p) => {
        made.current.places = p;
      },
      status: setStatus,
      show: (s) => {
        setShown(s);
        if (s) {
          made.current.trip = s;
          delete made.current.places;
        }
      },
      invite: (id) => {
        made.current.invite = id;
      },
      order: (o) => {
        made.current.order = o;
      },
    });
    const trip = getTrip(),
      songs = getPlan();
    if (trip && songs?.length) setShown({ trip, songs });
    setCanTalk(!!listener());
    loadRuntime()
      .then(async (r) => {
        const back = await r.open.finish();
        if (back)
          setNotice(
            back.status === "connected" ? "" : "OpenRouter didn't connect. Try again, or paste a key.",
          );
        setCanOpen(r.open.isAvailable());
        if (saved.engine && !back) {
          askOn(saved.engine, consent);
          setReady("chat");
        } else await begin(r.byok.loadTabByokSetup());
      })
      .catch((e) => {
        console.error(e);
        setNotice("The guide couldn't load. Check your connection, then try again.");
        setReady("setup");
      });
  }, [begin, consent]);
  useEffect(() => {
    saved.messages = messages;
    end.current?.scrollIntoView({ block: "end" });
  }, [messages, status, asking]);

  async function saveKey(event: React.FormEvent) {
    event.preventDefault();
    const { byok, providerFor } = await loadRuntime(),
      value = key.trim(),
      found = providerFor(value);
    if (!found && !(url.trim() && model.trim()))
      return setNotice("We don't recognise that key. Open Advanced and add its web address and model.");
    if (url.trim() && !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url.trim()))
      return setNotice("The web address must start with https://");
    const setup = { key: value, router: url.trim() || found!.router, model: model.trim() || found!.model };
    byok.upsertByokProfile({ name: found?.name ?? "My AI", ...setup });
    byok.saveTabByokSetup(setup);
    setKey("");
    await begin(setup);
  }
  async function forget() {
    const { byok } = await loadRuntime();
    for (const p of byok.loadByokStore().profiles) byok.deleteByokProfile(p.id);
    byok.saveTabByokSetup(null);
    engine.current = saved.engine = null;
    setMessages([]);
    setNotice("AI key removed from this browser.");
    setReady("chat");
  }
  async function ask(words: string) {
    const question = words.trim();
    if (!question || status) return;
    setMessages((m) => [...m, { who: "me", text: question }]);
    setText("");
    setNotice("");
    setStatus("Thinking");
    made.current = {};
    try {
      if (!engine.current) {
        const reply = await answerWithoutAI(question, actions.current!, consent);
        setMessages((m) => [
          ...m,
          reply === null
            ? {
                who: "guide",
                text: "That one needs an AI. Without one, you can ask for a place, something nearby, a loop, different songs, or a coffee ready at Tinleaf Café.",
                needsAI: true,
              }
            : { who: "guide", text: reply, ...made.current },
        ]);
        return setStatus("");
      }
      const answer = (
        await askGuide(engine.current, brief(question), () => !made.current.trip && !made.current.invite)
      )
        .replace(/\*\*|__|^#+ /gm, "")
        .trim();
      if (!made.current.order) {
        const trip = await showOrder(actions.current!, question).catch(() => null);
        if (trip) made.current.trip ??= trip;
      }
      // An order goes with its trip, even when the trip was planned on another screen.
      if (made.current.order && !made.current.trip) {
        const trip = getTrip(),
          songs = getPlan();
        if (trip && songs?.length) made.current.trip = { trip, songs };
      }
      setMessages((m) => [...m, { who: "guide", text: answer || "Done.", ai: true, ...made.current }]);
    } catch (e) {
      // The AI is busy or unreachable. Everyday requests still work without it.
      const reply =
        made.current.trip || made.current.invite
          ? null
          : await answerWithoutAI(question, actions.current!, consent).catch(() => null);
      setMessages((m) => [
        ...m,
        { who: "guide", text: reply ?? ((e as Error).message || "That didn't work."), ...made.current },
      ]);
    }
    setStatus("");
  }
  // Another screen can hand the guide a request, such as ordering at the café your agents agreed on.
  useEffect(() => {
    if (ready !== "chat" || !actions.current) return;
    let words = "";
    try {
      words = sessionStorage.getItem("ask") ?? "";
      sessionStorage.removeItem("ask");
    } catch {
      /* private mode */
    }
    if (words) ask(words);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Tapping a place plans it straight away, without waiting for the AI. */
  async function choose(place: Found) {
    if (status) return;
    made.current = {};
    setMessages((m) => [...m, { who: "me", text: place.name }]);
    const done = (await actions.current!.plan_trip({ placeId: place.id } as never)) as {
      ok: boolean;
      reason?: string;
      songs?: number;
      minutes?: number;
    };
    setMessages((m) => [
      ...m,
      {
        who: "guide",
        text: done.ok
          ? `${place.name} is a ${done.minutes}-minute walk, about ${songsText(done.songs!)}.`
          : done.reason!,
        ...made.current,
      },
    ]);
    setStatus("");
  }
  function talk() {
    if (talking) return mic.current?.stop();
    const Listen = listener();
    if (!Listen) return;
    let heard = "";
    const l = (mic.current = new Listen());
    l.lang = navigator.language;
    l.interimResults = true;
    l.onresult = (e) => {
      heard = [...e.results].map((r) => r[0].transcript).join("");
      setText(heard);
    };
    l.onend = () => {
      setTalking(false);
      if (heard.trim()) ask(heard);
    };
    l.onerror = () => {
      setTalking(false);
      setNotice("We couldn't hear you. Check that the microphone is allowed.");
    };
    setTalking(true);
    l.start();
  }

  return (
    <>
      <main className="with-tabs guide">
        {ready === "chat" && (
          <button
            type="button"
            className="round top-right"
            aria-label="AI model settings"
            onClick={() => setReady("setup")}
          >
            <Icon name="gear" />
          </button>
        )}
        <Sheet
          label="Guide"
          peek={PEEK}
          open={open || ready === "setup"}
          onOpen={setOpen}
          footer={
            ready === "chat" ? (
              <form
                className="ask-bar"
                onSubmit={(e) => {
                  e.preventDefault();
                  ask(text);
                }}
              >
                <input
                  data-agent-check="input"
                  aria-label="Ask the guide"
                  placeholder={talking ? "Listening…" : "Ask the guide"}
                  value={text}
                  maxLength={500}
                  autoComplete="off"
                  onChange={(e) => setText(e.target.value)}
                />
                {canTalk && !text.trim() ? (
                  <button
                    type="button"
                    className="ask-send"
                    aria-label={talking ? "Stop listening" : "Speak"}
                    aria-pressed={talking}
                    onClick={talk}
                  >
                    <Icon name="mic" />
                  </button>
                ) : null}
                <button
                  className="ask-send"
                  data-agent-check="send"
                  aria-label="Send message"
                  hidden={canTalk && !text.trim()}
                  disabled={!!status || !text.trim()}
                >
                  <Icon name="send" />
                </button>
              </form>
            ) : undefined
          }
        >
          {ready === "loading" && <p className="muted">Getting the guide ready…</p>}
          {ready === "setup" && (
            <>
              <h1>Connect an AI</h1>
              <p className="muted">
                The guide runs on your own AI account. Your key stays in this browser. What you ask, and the
                places and songs it finds, go to the AI you choose. Your exact location doesn&apos;t.
              </p>
              {notice && (
                <p className="note" role="status">
                  {notice}
                </p>
              )}
              {canOpen && (
                <>
                  <button
                    type="button"
                    className="button"
                    onClick={async () => (await loadRuntime()).open.connect("Songs Away", setNotice)}
                  >
                    Connect with OpenRouter
                  </button>
                  <p className="muted">Free to use, with a daily limit.</p>
                </>
              )}
              <form className="stack key-form" onSubmit={saveKey}>
                <label htmlFor="ai-key">Or paste an API key</label>
                <input
                  id="ai-key"
                  data-agent-check="key"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={key}
                  required
                  onChange={(e) => setKey(e.target.value)}
                />
                <p className="muted">
                  Works with Google AI Studio, Groq, OpenAI, Anthropic, OpenRouter and Otari.
                </p>
                <details>
                  <summary>Advanced</summary>
                  <div className="stack">
                    <label htmlFor="ai-url">Provider web address</label>
                    <input
                      id="ai-url"
                      type="url"
                      value={url}
                      placeholder="Filled in for you"
                      onChange={(e) => setUrl(e.target.value)}
                    />
                    <label htmlFor="ai-model">Model</label>
                    <input
                      id="ai-model"
                      value={model}
                      placeholder="Filled in for you"
                      onChange={(e) => setModel(e.target.value)}
                    />
                  </div>
                </details>
                <button className="button plain" data-agent-check="key-save">
                  Save key
                </button>
              </form>
              <div className="links">
                <button type="button" className="link" onClick={() => setReady("chat")}>
                  Cancel
                </button>
                {engine.current && (
                  <button type="button" className="link danger" onClick={forget}>
                    Remove AI key
                  </button>
                )}
              </div>
            </>
          )}
          {ready === "chat" && (
            <>
              <h1 className="hidden-label">Guide</h1>
              {!messages.length && <Where {...place} />}
              {!messages.length && !place.ask && (
                <section>
                  <h2 className="group-title">Try asking</h2>
                  <ul className="group">
                    {ideas.map(([idea, icon, tint]) => (
                      <li key={idea}>
                        <button type="button" className="row" onClick={() => ask(idea)}>
                          <Chip icon={icon} tint={tint} />
                          <span>{idea}</span>
                          <Icon name="next-row" size={16} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {!messages.length && !engine.current && (
                <section>
                  <h2 className="group-title">Ask anything else</h2>
                  <ul className="group">
                    <li>
                      <button type="button" className="row" onClick={() => setReady("setup")}>
                        <Chip icon="chat" tint="blue" />
                        <span>Connect an AI</span>
                        <Icon name="next-row" size={16} />
                      </button>
                    </li>
                  </ul>
                </section>
              )}
              <div className="chat" role="log" aria-label="Conversation">
                {messages.map((m, i) => (
                  <div key={i} className={`bubble ${m.who}`} data-ai={m.ai || undefined}>
                    <p>{m.text}</p>
                    {m.places && (
                      <ul className="found">
                        {m.places.map((f) => (
                          <li key={f.id}>
                            <button type="button" className="trip-card" onClick={() => choose(f)}>
                              <span className="names">
                                <b>{f.name}</b>
                              </span>
                              <span className="found-songs">{f.minutes} min</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {m.trip && (
                      <button type="button" className="trip-card" onClick={() => router.push("/trip")}>
                        <span className="names">
                          <b>
                            {minutesText(m.trip.trip.route.seconds)}{" "}
                            {m.trip.trip.mode === "car" ? "drive" : "walk"}
                          </b>
                          <small>
                            {m.trip.trip.to.label.split(",")[0]}, {songsText(m.trip.songs.length)}
                          </small>
                        </span>
                        <span className="link">View Trip</span>
                      </button>
                    )}
                    {m.order && (
                      <a className="trip-card" href={m.order.url} target="_blank" rel="noreferrer">
                        <span className="names">
                          <b>
                            {m.order.drink}, {m.order.price}
                          </b>
                          <small>They see minutes left, not your location</small>
                        </span>
                        <span className="link">Order</span>
                      </a>
                    )}
                    {m.needsAI && (
                      <button type="button" className="trip-card" onClick={() => setReady("setup")}>
                        <span className="names">
                          <b>Connect an AI</b>
                          <small>Ask anything, in your own words</small>
                        </span>
                        <Icon name="next-row" size={16} />
                      </button>
                    )}
                    {m.invite && (
                      <button type="button" className="trip-card" onClick={() => router.push(m.invite!)}>
                        <span className="names">
                          <b>{m.invite.startsWith("/talk") ? "Meet in the Middle" : "Meet in the Middle"}</b>
                          <small>Invite ready</small>
                        </span>
                        <span className="link">Open Invite</span>
                      </button>
                    )}
                  </div>
                ))}
                {asking && (
                  <section className="bubble guide consent" aria-label={`Ask ${asking.name}?`}>
                    <b>Ask {asking.name}?</b>
                    <p>This is all {asking.host} gets:</p>
                    <blockquote>{asking.text}</blockquote>
                    <div className="two">
                      <button type="button" className="button plain" onClick={() => asking.answer(false)}>
                        Don&apos;t Ask
                      </button>
                      <button type="button" className="button" onClick={() => asking.answer(true)}>
                        Ask
                      </button>
                    </div>
                  </section>
                )}
                {status && !asking && (
                  <p className="bubble guide thinking" role="status">
                    <span className="dots">
                      <i />
                      <i />
                      <i />
                    </span>
                    {status}
                  </p>
                )}
              </div>
              {notice && (
                <p className="note" role="status">
                  {notice}
                </p>
              )}
              <div ref={end} />
            </>
          )}
        </Sheet>
      </main>
      <Tabs />
    </>
  );
}
