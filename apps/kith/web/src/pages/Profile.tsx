import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, useMe } from "../api.ts";
import { initials } from "../format.ts";
import { signInHref } from "../signin.ts";
import { Button } from "@srdtown/ui/react/button";
import { Confirm } from "@srdtown/ui/react/confirm";
import { SubmitButton } from "../components/SubmitButton.tsx";

export function Profile() {
  const me = useMe();
  const client = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const remove = useMutation({
    mutationFn: () => api<{ said: string }>("/console/me/delete", { method: "POST" }),
    onSuccess: () => void client.invalidateQueries(),
  });

  if (me.isPending) return <main className="page" aria-busy="true" />;
  if (!me.data?.signedIn) {
    return (
      <main className="page">
        <h1>Your profile</h1>
        {remove.data ? <p className="notice">{remove.data.said}</p> : null}
        <p className="muted">Sign in to see your games and what Kith keeps about you.</p>
        <div className="row">
          <Button variant="primary" href={signInHref()}>
            Sign in with Discord
          </Button>
        </div>
      </main>
    );
  }

  const user = me.data.user;
  return (
    <main className="page">
      <div className="row" style={{ gap: 16 }}>
        <span className="avatar" style={{ width: 64, height: 64, fontSize: 18 }}>
          {user.avatarUrl ? <img src={user.avatarUrl} alt="" /> : initials(user.name)}
        </span>
        <div className="stack" style={{ gap: 4 }}>
          <h1 style={{ fontSize: 28 }}>{user.name}</h1>
          <span className="label">Signed in with Discord as {me.data.organiser ? "an organiser" : "a player"}</span>
        </div>
      </div>

      <Feeds />

      <section className="panel">
        <h2 className="panel-head label">You and Kith</h2>
        <div className="panel-body">
          <p className="muted">
            Kith keeps your Discord id, name and avatar, your answers and seats, and your feed token.{" "}
            <a href="/privacy">What Kith knows about you</a>
          </p>
          <div className="row">
            <form method="post" action="/console/logout">
              <SubmitButton>
                Sign out
              </SubmitButton>
            </form>
            {confirming ? (
              <>
                <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
                  Yes, delete everything Kith holds about me
                </Button>
                <Button onClick={() => setConfirming(false)}>
                  Keep it
                </Button>
              </>
            ) : (
              <Button onClick={() => setConfirming(true)}>
                Delete my data
              </Button>
            )}
          </div>
          {remove.error ? <p className="notice error">{remove.error.message}</p> : null}
        </div>
      </section>
    </main>
  );
}

/** Your calendar feeds, from `/console/me/feeds`: one for everything, one per table. */
interface FeedsPanel {
  links: { label: string; url: string }[];
  lag: string;
}

/**
 * Your own ICS feeds, to subscribe a calendar app to, and the button that
 * makes new ones. The token in them is a credential, so the panel is only
 * ever read off the session cookie, and new links stop the old ones at once.
 */
function Feeds() {
  const client = useQueryClient();
  const feeds = useQuery({ queryKey: ["feeds"], queryFn: () => api<FeedsPanel>("/console/me/feeds"), retry: false });
  const rotate = useMutation({
    mutationFn: () => api<FeedsPanel>("/console/me/feeds/rotate", { method: "POST", body: {} }),
    onSuccess: (panel) => client.setQueryData(["feeds"], panel),
  });
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
      setTimeout(() => setCopied((now) => (now === url ? null : now)), 2000);
    } catch {
      // No clipboard: the address is in the box beside the button, selectable.
    }
  };
  if (!feeds.data) return feeds.isError ? <p className="notice error">{feeds.error.message}</p> : null;
  return (
    <section className="panel">
      <h2 className="panel-head label">Calendar feeds</h2>
      <div className="panel-body stack" style={{ gap: 12 }}>
        <p className="muted">Subscribe a calendar app to one of these to see your sessions in it.</p>
        <ul className="plan-list">
          {feeds.data.links.map((link) => (
            <li key={link.url}>
              <strong>{link.label}</strong>
              <span className="row" style={{ gap: 8, flex: 1, justifyContent: "flex-end" }}>
                <input
                  className="feed-url"
                  readOnly
                  value={link.url}
                  aria-label={`${link.label} feed address`}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <Button variant="quiet" onClick={() => void copy(link.url)}>
                  {copied === link.url ? "Copied" : "Copy"}
                </Button>
              </span>
            </li>
          ))}
        </ul>
        <p className="muted">{feeds.data.lag}</p>
        <div className="row">
          <Button variant="danger" disabled={rotate.isPending} onClick={() => setConfirming(true)}>
            Make new links
          </Button>
        </div>
        {rotate.error ? <p className="notice error">{rotate.error.message}</p> : null}
      </div>
      <Confirm
        open={confirming}
        heading="Make new links?"
        message="Every link above stops working at once, and every calendar you've subscribed has to be given its new one by hand."
        confirmLabel="Make new links"
        cancelLabel="Keep these"
        danger
        onStConfirm={() => {
          setConfirming(false);
          rotate.mutate();
        }}
        onStCancel={() => setConfirming(false)}
      />
    </section>
  );
}
