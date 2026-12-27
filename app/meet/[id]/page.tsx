"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Icon from "@/components/Icon";
import MeetForm from "@/components/MeetForm";
import { getMeet, post, setMeet, setTrip, useNow } from "@/lib/client";
import type { Place, Route } from "@/lib/types";

type Walk = { seconds: number; songs: number };
type View = {
  state: "waiting" | "choosing" | "agreed";
  me: string;
  them: string;
  estimate: boolean;
  options: { place: Place; mine: Walk; theirs: Walk }[];
  myPick: number | null;
  theirPick: number | null;
  agreed: { index: number; leaveAt: number; meetAt: number } | null;
};

const FOR: Record<string, string> = {
  coffee: "for coffee",
  food: "for food",
  park: "in a park",
  sight: "somewhere to see",
};

const mins = (s: number) => `${Math.max(1, Math.round(s / 60))} min`;
const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export default function MeetPage() {
  const router = useRouter(),
    { id } = useParams<{ id: string }>();
  const [mine, setMine] = useState<{ key: string; spot: Place } | null | undefined>(undefined);
  const [invite, setInvite] = useState<{ from: string; kind: string; full: boolean } | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState("");
  const [gone, setGone] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const now = useNow(1000);
  const key = mine?.key,
    agreed = view?.state === "agreed";

  useEffect(() => {
    const saved = getMeet();
    setMine(saved?.id === id ? saved : null);
  }, [id]);
  useEffect(() => {
    if (mine === null)
      post<{ from: string; kind: string; full: boolean }>("/api/meet", { action: "invite", id })
        .then(setInvite)
        .catch((e) => setGone(e.message));
  }, [mine, id]);
  useEffect(() => {
    if (!key || agreed) return;
    const look = () =>
      post<View>("/api/meet", { action: "look", id, key })
        .then(setView)
        .catch((e: Error) => {
          if (/ended/.test(e.message)) setGone(e.message);
        });
    look();
    const timer = setInterval(look, 3000);
    return () => clearInterval(timer);
  }, [id, key, agreed]);

  async function pick(index: number) {
    setError("");
    try {
      setView(await post<View>("/api/meet", { action: "pick", id, key, index }));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function send() {
    const text = "Meet me in the middle?";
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
  async function start(to: Place) {
    setBusy(true);
    setError("");
    try {
      const route = await post<Route>("/api/route", { from: mine!.spot, to, mode: "walk" });
      setTrip({ from: mine!.spot, to, route, mode: "walk" });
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
          {invite.from} wants to meet {FOR[invite.kind]}
        </h1>
        <MeetForm
          button="Find the middle"
          busyText="Finding the middle…"
          note={`${invite.from} will see how long your walk is, not where you are.`}
          onReady={async (me) => {
            const { key } = await post<{ key: string }>("/api/meet", {
              action: "join",
              id,
              name: me.name,
              song: me.song,
              spot: { lat: me.spot.lat, lon: me.spot.lon },
            });
            setMeet({ id, key, spot: me.spot });
            setMine({ key, spot: me.spot });
          }}
        />
      </main>
    );
  if (!view || now === null) return <main className="page meet" />;
  if (view.state === "waiting")
    return (
      <main className="page meet">
        <h1>Send this to your friend</h1>
        <p className="muted">We&apos;ll find the middle when they open it.</p>
        <div className="message" style={{ fontSize: 15, fontWeight: 500, overflowWrap: "anywhere" }}>
          {location.href}
        </div>
        <button type="button" className="button" onClick={send}>
          {copied ? "Copied" : "Send invite"}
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
            post("/api/meet", { action: "cancel", id, key }).catch(() => {});
            setMeet(null);
            router.push("/");
          }}
        >
          Cancel invite
        </button>
      </main>
    );

  const both = (o: View["options"][number]) => (
    <dl className="walks">
      <div>
        <dt>You</dt>
        <dd>
          <b>{mins(o.mine.seconds)}</b> walk
        </dd>
      </div>
      <div>
        <dt>{view.them}</dt>
        <dd>
          <b>{mins(o.theirs.seconds)}</b> walk
        </dd>
      </div>
    </dl>
  );
  if (view.agreed) {
    const o = view.options[view.agreed.index],
      wait = Math.ceil((view.agreed.leaveAt - now) / 60_000);
    return (
      <main className="page meet">
        <p className="muted">Meeting {view.them}</p>
        <h1>{o.place.label}</h1>
        <section className="card">{both(o)}</section>
        <p className="leave">
          {wait > 0 ? (
            <>
              Leave in <b>{wait} min</b> to arrive together around {time(view.agreed.meetAt)}
            </>
          ) : (
            <>
              <b>Leave now</b> to arrive together around {time(view.agreed.meetAt)}
            </>
          )}
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="button bottom" disabled={busy} onClick={() => start(o.place)}>
          {busy ? "Finding your way…" : "Get My Route"}
        </button>
      </main>
    );
  }
  return (
    <main className="page meet">
      <div>
        <h1>You and {view.them}</h1>
        <p className="muted">
          {view.theirPick !== null
            ? `${view.them} picked ${view.options[view.theirPick].place.label}.`
            : view.myPick !== null
              ? `Waiting for ${view.them} to agree.`
              : "Pick a place. It's set when you both agree."}
        </p>
      </div>
      {view.options.map((o, i) => (
        <button
          key={o.place.label}
          type="button"
          className="card meet-option"
          aria-pressed={view.myPick === i}
          onClick={() => pick(i)}
        >
          <span className="meet-name">
            <b>{o.place.label}</b>
            {view.myPick === i ? (
              <span className="tick">
                <Icon name="check" size={21} />
              </span>
            ) : view.theirPick === i ? (
              <span className="agree">Agree</span>
            ) : null}
          </span>
          {both(o)}
        </button>
      ))}
      {view.estimate && <p className="muted">Walking times are estimates.</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}
