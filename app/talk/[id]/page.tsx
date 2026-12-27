"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import MeetForm from "@/components/MeetForm";
import { getMeet, post, setMeet, setTrip } from "@/lib/client";
import { askGuide, loadRuntime, startEngine, stopWhen } from "@/lib/guide";
import { companionActions, Side, type MyTalk, type Talk } from "@/lib/talk";
import type { Route } from "@/lib/types";

const FOR: Record<string, string> = {
  coffee: "for coffee",
  food: "for food",
  park: "in a park",
  sight: "somewhere to see",
};

const soon = <T,>(job: Promise<T>, ms: number) =>
  Promise.race([job, new Promise<never>((_, no) => setTimeout(() => no(new Error("Too slow")), ms))]);

export default function TalkPage() {
  const router = useRouter(),
    { id } = useParams<{ id: string }>();
  const [mine, setMine] = useState<MyTalk | null | undefined>(undefined);
  const [invite, setInvite] = useState<{
    from: string;
    kind: string;
    area: string;
    full: boolean;
    colombo?: boolean;
  } | null>(null);
  const [talk, setTalk] = useState<Talk | null>(null);
  const [gone, setGone] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [brain, setBrain] = useState<"" | "ai" | "rules">("");
  const side = useRef<Side | null>(null),
    end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = getMeet();
    setMine(saved?.id === id ? saved : null);
  }, [id]);
  useEffect(() => {
    if (mine === null)
      post<NonNullable<typeof invite>>("/api/talk", { action: "invite", id })
        .then(setInvite)
        .catch((e) => setGone(e.message));
  }, [mine, id]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [talk?.log.length]);

  // This person's agent. It uses their AI when one is connected, and simple rules when it isn't or the AI is busy.
  useEffect(() => {
    if (!mine) return;
    const s = (side.current = new Side(mine));
    s.onChange = setTalk;
    (globalThis as { companionActions?: object }).companionActions = companionActions(s);
    (async () => {
      await s.look();
      while (s.talk.names.length < 2 && !s.stopped) {
        await new Promise((r) => setTimeout(r, 1200));
        await s.look();
      }
      if (s.stopped || s.talk.agreed !== null || s.talk.over) return;
      const setup = await loadRuntime()
        .then((r) => r.byok.loadTabByokSetup())
        .catch(() => null);
      let engine =
        setup && (setup.key || setup.router)
          ? await startEngine(setup, async () => false, "/companion").catch(() => null)
          : null;
      setBrain(engine ? "ai" : "rules");
      await s.measure();
      const think = async (request: string, ms: number, done: () => boolean) => {
        if (!engine) return;
        const before = s.talk.log.length;
        engine.resetHistory();
        stopWhen(done);
        try {
          await soon(
            askGuide(engine, request, () => s.talk.log.length === before),
            ms,
          );
        } catch (e) {
          if (done()) return;
          console.info("Companion: carrying on without the AI.", (e as Error).message);
          engine = null;
          setBrain("rules");
        } finally {
          stopWhen(null);
        }
      };
      if (s.talk.me === 0) {
        await think(
          `Agree on a place with ${s.talk.names[1]}'s agent now. Start with ${s.first()} minutes.`,
          230_000,
          () => s.talk.agreed !== null,
        );
        await s.look();
        if (s.talk.agreed === null && s.talk.log.length % 2) await s.heard(s.talk.log.length);
        if (s.talk.agreed === null) await s.settle();
      } else
        while (s.talk.agreed === null && !s.stopped) {
          if (!(s.talk.log.length % 2)) await s.heard(s.talk.log.length);
          if (s.talk.over) return;
          const last = s.talk.log.at(-1)!,
            count = s.talk.log.length;
          await think(
            last.type === "ask"
              ? `${s.talk.names[0]}'s agent asks which places are within a ${last.minutes}-minute walk of your person. ${s.within(last.minutes!).length || "None"} of the ${s.talk.places.length} are. Answer it.`
              : `${s.talk.names[0]}'s agent suggests ${s.names([last.id!])[0]}. You ${s.said(last.id!) ? "already said it is" : "have not said it is"} close enough. Reply.`,
            150_000,
            () => s.talk.log.length > count,
          );
          if (s.talk.log.length === count) await s.respond();
        }
    })().catch((e: Error) => {
      if (s.stopped) return;
      if (/ended/.test(e.message)) setGone(e.message);
      else setError(e.message);
    });
    return () => {
      s.stopped = true;
    };
  }, [mine]);

  async function send() {
    const text = `Meet me ${FOR[talk!.kind]} around ${talk!.area}?`;
    if (navigator.share) {
      try {
        await navigator.share({ text, url: location.href });
      } catch {
        /* closed */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${location.href}`);
      setCopied(true);
    } catch {
      setError("Copying didn't work. Copy the address from the top of your browser.");
    }
  }
  async function route() {
    setBusy(true);
    setError("");
    const to = talk!.places[talk!.agreed!],
      from = mine!.spot;
    try {
      setTrip({ from, to, route: await post<Route>("/api/route", { from, to, mode: "walk" }), mode: "walk" });
      router.push("/trip");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  if (gone || invite?.full)
    return (
      <main className="page meet">
        <h1>This invite has ended</h1>
        <Link className="button" href="/meet">
          Start a new one
        </Link>
      </main>
    );
  if (mine === null && invite)
    return (
      <main className="page meet">
        <p className="brand">
          <img className="logo small" src="/logo/songs-away-512.png" alt="" width={26} height={26} />
          Songs Away
        </p>
        <h1>
          {invite.from} wants to meet {FOR[invite.kind]} around {invite.area}
        </h1>
        <MeetForm
          button="Let Our Agents Agree"
          busyText="Waking your agent…"
          colombo={invite.colombo}
          note="Your agent only says which places are close enough. It never says where you are."
          onReady={async (me) => {
            const { key } = await post<{ key: string }>("/api/talk", { action: "join", id, name: me.name });
            const next = { id, key, spot: me.spot };
            setMeet(next);
            setMine(next);
          }}
        />
      </main>
    );
  if (!talk)
    return (
      <main className="page meet">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </main>
    );
  if (talk.names.length < 2)
    return (
      <main className="page meet">
        <h1>Send this to your friend</h1>
        <p className="muted">Your agents will agree on a place around {talk.area} when they open it.</p>
        <div className="message" style={{ fontSize: 15, fontWeight: 500, overflowWrap: "anywhere" }}>
          {location.href}
        </div>
        <button type="button" className="button" onClick={send}>
          {copied ? "Copied" : "Send Invite"}
        </button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          className="link"
          onClick={() => {
            post("/api/talk", { action: "cancel", id, key: mine!.key }).catch(() => {});
            setMeet(null);
            router.push("/");
          }}
        >
          Cancel invite
        </button>
      </main>
    );

  const them = talk.names[1 - talk.me],
    s = side.current!,
    chosen = talk.agreed === null ? null : talk.places[talk.agreed];
  const names = (ids: number[]) => ids.map((i) => talk.places[i].label.split(",")[0]);
  const turn = talk.log.length % 2 ? 1 : 0;
  return (
    <main className="page talk">
      <header>
        <span className="face a">{talk.names[talk.me][0]}</span>
        <div>
          <h1>
            {talk.over ? "Too far apart" : chosen ? "Meeting in the middle" : `Your agent and ${them}'s`}
          </h1>
          <p className="muted">
            {brain === "ai" ? "Thinking with your AI" : brain ? "Working without an AI" : "Waking up"}
          </p>
        </div>
        <span className="face b">{them[0]}</span>
      </header>
      <div className="chat" role="log" aria-label="What the agents said">
        {talk.log.map((l, i) => (
          <div key={i} className={`bubble ${l.who === talk.me ? "me" : "guide"}`} data-type={l.type}>
            <p>{l.text}</p>
            {l.type === "answer" && l.ids!.length > 0 && (
              <ul className="tags">
                {names(l.ids!).map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {talk.agreed === null && !talk.over && !error && (
          <p className={`bubble thinking ${turn === talk.me ? "me" : "guide"}`} role="status">
            <span className="dots">
              <i />
              <i />
              <i />
            </span>
          </p>
        )}
      </div>
      <footer className="stack">
        {chosen ? (
          <section className="card">
            <h2>{chosen.label.split(",")[0]}</h2>
            <p className="muted">In the middle for both of you.</p>
          </section>
        ) : null}
        {talk.over && (
          <Link className="button" href="/meet">
            Try Another Area
          </Link>
        )}
        <dl className="shared">
          <dt>Shared</dt>
          <dd>Which places are close enough</dd>
          <dt>Never shared</dt>
          <dd>Where you are</dd>
        </dl>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {chosen && (
          <button type="button" className="button" disabled={busy} onClick={route}>
            {busy ? "Finding your way…" : "Get My Route"}
          </button>
        )}
      </footer>
      <div ref={end} />
    </main>
  );
}
