"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { KINDS, TINT } from "@/components/Chip";
import Icon from "@/components/Icon";
import Tabs from "@/components/Tabs";
import MeetForm from "@/components/MeetForm";
import PlaceInput from "@/components/PlaceInput";
import { post, setMeet } from "@/lib/client";
import type { Place } from "@/lib/types";

export default function StartMeet() {
  const router = useRouter();
  const [kind, setKind] = useState("coffee");
  const [around, setAround] = useState<Place | null>(null);
  const [problem, setProblem] = useState("");
  return (
    <>
      <main className="page tabbed">
        <h1 className="large">Meet</h1>
        <p className="muted">Find somewhere halfway between you and a friend, and arrive together.</p>
        <div className="kinds big" role="group" aria-label="What for">
          {KINDS.map(([id, name, icon, tint]) => (
            <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>
              <i style={{ background: TINT[tint] }}>
                <Icon name={icon} size={30} />
              </i>
              {name}
            </button>
          ))}
        </div>
        <PlaceInput
          bare
          label="Meet around"
          placeholder="Meet around a place (optional)"
          value={around}
          onChange={setAround}
          onError={setProblem}
        />
        {problem && (
          <p className="error" role="alert">
            {problem}
          </p>
        )}
        <MeetForm
          button="Invite a friend"
          busyText="Making your invite…"
          note={
            around
              ? "Your agents will find a place in the middle there. Neither one says where you are."
              : "They'll see how long your walk is, not where you are."
          }
          onReady={async (me) => {
            if (around) {
              const made = await post<{ id: string; key: string }>("/api/talk", {
                action: "create",
                kind,
                name: me.name,
                area: { label: around.label.split(",")[0], lat: around.lat, lon: around.lon },
              });
              setMeet({ ...made, spot: me.spot });
              return router.push(`/talk/${made.id}`);
            }
            const { id, key } = await post<{ id: string; key: string }>("/api/meet", {
              action: "create",
              kind,
              name: me.name,
              song: me.song,
              spot: { lat: me.spot.lat, lon: me.spot.lon },
            });
            setMeet({ id, key, spot: me.spot });
            router.push(`/meet/${id}`);
          }}
        />
      </main>
      <Tabs />
    </>
  );
}
