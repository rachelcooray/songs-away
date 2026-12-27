"use client";
import Link from "next/link";
import { useState } from "react";
import { post } from "@/lib/client";

export default function Setup() {
  const [key, setKey] = useState("");
  const [state, setState] = useState<"" | "busy" | "done">("");
  const [error, setError] = useState("");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setState("busy");
    setError("");
    try {
      await post("/api/setup", { key });
      setKey("");
      setState("done");
    } catch (e) {
      setError((e as Error).message);
      setState("");
    }
  }

  return (
    <main>
      <form className="page" onSubmit={save}>
        <div className="top">
          <Link className="brand" href="/">
            Songs Away
          </Link>
        </div>
        <h1>{state === "done" ? "Real streets are on" : "Turn on real streets"}</h1>
        {state === "done" ? (
          <>
            <p>Your key works and it&apos;s saved.</p>
            <Link className="button" href="/">
              Plan a trip
            </Link>
          </>
        ) : (
          <>
            <div className="stack">
              <label htmlFor="key">openrouteservice key</label>
              <input
                id="key"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={key}
                required
                onChange={(e) => setKey(e.target.value)}
              />
              <p className="muted">
                Copy it from your HeiGIT account. It&apos;s checked, then saved in one file on this computer.
              </p>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="button" disabled={state === "busy" || !key}>
              {state === "busy" ? "Checking…" : "Save key"}
            </button>
          </>
        )}
      </form>
    </main>
  );
}
