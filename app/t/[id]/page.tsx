import type { Metadata } from "next";
import Link from "next/link";
import FriendView from "@/components/FriendView";
import { forFriend } from "@/lib/share-server";
import { findTrip } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "On the way | Songs Away",
  robots: { index: false },
  referrer: "no-referrer",
};

export default async function FriendPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params,
    trip = await findTrip(id);
  if (trip) return <FriendView id={id} start={forFriend(trip)} />;
  return (
    <main className="page">
      <div className="top">
        <Link className="brand" href="/">
          Songs Away
        </Link>
      </div>
      <h1>This trip has ended</h1>
      <p>Links stop working after they arrive.</p>
      <Link className="button" href="/">
        Get Songs Away
      </Link>
    </main>
  );
}
