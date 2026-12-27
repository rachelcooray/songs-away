"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Chip from "@/components/Chip";
import Icon from "@/components/Icon";
import Tabs from "@/components/Tabs";
import { forgetApple } from "@/lib/apple";
import { clearAll, getPrefs, noPrefs, setPrefs, type Prefs } from "@/lib/client";

export default function Profile() {
  const [prefs, show] = useState<Prefs>(noPrefs);
  const [cleared, setCleared] = useState(false);
  const [mine, setMine] = useState(false); // Setup only shows on the computer that runs the app.
  useEffect(() => {
    show(getPrefs());
    setMine(["localhost", "127.0.0.1"].includes(location.hostname));
  }, []);
  const change = (next: Partial<Prefs>) => {
    setPrefs(next);
    show({ ...prefs, ...next });
    setCleared(false);
  };
  return (
    <>
      <main className="page tabbed">
        <h1 className="large">Profile</h1>
        {prefs.photo && <img className="avatar" src={prefs.photo} alt="" />}
        <section>
          <ul className="group">
            <li className="row">
              <Chip icon="person" tint="indigo" />
              <label htmlFor="name">Name</label>
              <input
                id="name"
                className="row-input"
                placeholder="First name"
                value={prefs.name}
                maxLength={30}
                autoComplete="given-name"
                onChange={(e) => change({ name: e.target.value })}
              />
            </li>
            <li className="row">
              <Chip icon="voice" tint="green" />
              <label htmlFor="voice">Spoken directions</label>
              <input
                id="voice"
                type="checkbox"
                role="switch"
                className="switch"
                checked={prefs.voice}
                onChange={(e) => change({ voice: e.target.checked })}
              />
            </li>
          </ul>
          <p className="group-note">Friends see your name when you send them a trip.</p>
        </section>
        <section className="card stack">
          <h2 className="with-chip">
            <Chip icon="lock" tint="blue" />
            Your privacy
          </h2>
          <p>
            Your location is used to plan and follow a trip. To find a route, your start and destination go to
            openrouteservice.
          </p>
          <p>
            A shared link holds your first name, your songs and the timing. It stops working soon after you
            arrive.
          </p>
          <p>
            Shared trips and invites are encrypted before they&apos;re stored, and deleted once they expire.
            For Meet in the Middle, your starting point is kept only until your friend joins, for an hour at
            most.
          </p>
          <p>
            The guide sends what you ask, and the places and songs it finds, to the AI you connect. It never
            sends your exact location.
          </p>
          <button
            type="button"
            className="link danger"
            onClick={() => {
              clearAll();
              forgetApple();
              show(noPrefs);
              setCleared(true);
            }}
          >
            Clear everything saved in this browser
          </button>
          {cleared && <p role="status">Cleared.</p>}
        </section>
        <ul className="group">
          <li>
            <Link className="row" href="/welcome#setup">
              <Chip icon="person" tint="pink" />
              <span>Name, picture and music</span>
              <Icon name="next-row" size={16} />
            </Link>
          </li>
          <li>
            <Link className="row" href="/guide">
              <Chip icon="chat" tint="orange" />
              <span>AI for the guide</span>
              <Icon name="next-row" size={16} />
            </Link>
          </li>
          {mine && (
            <>
              <li>
                <Link className="row" href="/setup">
                  <Chip icon="key" tint="teal" />
                  <span>Map key</span>
                  <Icon name="next-row" size={16} />
                </Link>
              </li>
              <li>
                <Link className="row" href="/setup/database">
                  <Chip icon="lock" tint="indigo" />
                  <span>Database</span>
                  <Icon name="next-row" size={16} />
                </Link>
              </li>
            </>
          )}
        </ul>
      </main>
      <Tabs />
    </>
  );
}
