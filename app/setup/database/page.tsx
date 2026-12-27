"use client";
import Link from "next/link";
import { useState } from "react";
import { post } from "@/lib/client";

export default function DatabaseSetup() {
  const [url, setUrl] = useState("");
  const [key, setKey] = useState("");
  const [state, setState] = useState<"" | "busy" | "done">("");
  const [error, setError] = useState("");
  async function save(event: React.FormEvent) {
    event.preventDefault();
    setState("busy");
    setError("");
    try {
      await post("/api/setup/database", { url, key });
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
        <h1>{state === "done" ? "The database is connected" : "Connect the database"}</h1>
        {state === "done" ? (
          <>
            <p>New shared trips and invites are saved there, encrypted.</p>
            <Link className="button" href="/">
              Plan a trip
            </Link>
          </>
        ) : (
          <>
            <div className="stack">
              <label htmlFor="url">Supabase project address</label>
              <input
                id="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="https://abcdefgh.supabase.co"
                value={url}
                required
                onChange={(e) => setUrl(e.target.value)}
              />
            </div>
            <div className="stack">
              <label htmlFor="key">Secret key</label>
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
                In Supabase: Project Settings, API Keys. It&apos;s checked, then saved in one file on this
                computer.
              </p>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="button" disabled={state === "busy" || !key || !url}>
              {state === "busy" ? "Checking…" : "Connect"}
            </button>
          </>
        )}
      </form>
    </main>
  );
}
