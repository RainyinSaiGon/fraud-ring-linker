import { useEffect, useState } from "react";
import { FlaskConical, LogOut, Moon, Sun } from "lucide-react";
import { currentSession, onSessionChange, signOut, signOutReason, type Session } from "./auth";
import { signOutEverywhere } from "./oidc";
import { AccountView } from "./components/AccountView";
import { ClusterView } from "./components/ClusterView";
import { ProposalView } from "./components/ProposalView";
import { ReviewQueue, initialQueue } from "./components/ReviewQueue";
import { SignIn } from "./components/SignIn";

export type Route =
  | { page: "queue" }
  | { page: "cluster"; clusterId: string }
  | { page: "account"; accountId: string }
  | { page: "proposal"; proposalId: string };

/** Routes are hash-based (#/clusters/c12) so links and refreshes work with no server routing. */
export function parseRoute(hash: string): Route {
  const cluster = /^#\/clusters\/([A-Za-z0-9]+)$/.exec(hash);
  if (cluster?.[1]) return { page: "cluster", clusterId: cluster[1] };
  // The service's account ID characters; ":" may arrive percent-encoded.
  const account = /^#\/accounts\/((?:[A-Za-z0-9._:-]|%3[Aa]){1,128})$/.exec(hash);
  if (account?.[1]) return { page: "account", accountId: decodeURIComponent(account[1]) };
  const proposal = /^#\/proposals\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/.exec(hash);
  if (proposal?.[1]) return { page: "proposal", proposalId: proposal[1] };
  return { page: "queue" };
}

const ROLE_NAMES: Record<string, string> = { analyst: "Analyst", auditor: "Auditor", ingest: "Ingest" };

export function App({ signInError }: { signInError?: string | null } = {}) {
  const [queue, setQueue] = useState(initialQueue);
  const [hash, setHash] = useState(window.location.hash);
  const [session, setSession] = useState<Session | null>(() => currentSession());

  useEffect(() => onSessionChange(() => {
    const next = currentSession();
    if (!next) setQueue(initialQueue);
    setSession(next);
  }), []);

  // Sign out when the token expires, rather than on the next refused call.
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(
      () => signOut("Your session has ended. Sign in again."),
      Math.max(0, Math.min(session.expiresAt - Date.now(), 2 ** 31 - 1)),
    );
    return () => clearTimeout(timer);
  }, [session]);

  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash);
      document.querySelector("header")?.scrollIntoView?.();
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const [light, setLight] = useState(() => {
    try { return localStorage.getItem("ringlink.theme") === "light"; }
    catch { return false; }
  });

  function toggleTheme() {
    setLight(!light);
    try { localStorage.setItem("ringlink.theme", light ? "dark" : "light"); }
    catch { /* The theme also works without persistent browser storage. */ }
  }

  const route = parseRoute(hash);
  const themeLabel = light ? "Switch to dark mode" : "Switch to light mode";
  return (
    <div className={`app ${session ? "workspace" : "welcome"} ${light ? "light" : ""}`}>
      <header className="topbar">
        <div className="shell bar-inner">
          <a href="#/" className="brand" aria-label="Ringlink home">
            <img src="/mark.svg" width="37" height="37" alt="" />Ringlink
          </a>
          <span className="synthetic"><FlaskConical />Synthetic data only</span>
          <button type="button" className="icon-button" aria-label={themeLabel} title={themeLabel} onClick={toggleTheme}>
            {light ? <Moon/> : <Sun/>}
          </button>
          {session && (
            <div className="identity">
              <span className="avatar" aria-hidden="true">{session.name.slice(0, 1).toUpperCase()}</span>
              <span className="session">
                Signed in as <strong>{session.name}</strong>
                {session.roles.length > 0 && (
                  <span className="role"> ({session.roles.map((r) => ROLE_NAMES[r] ?? r).join(", ")})</span>
                )}
              </span>
              <button type="button" className="icon-button" aria-label="Sign out" title="Sign out" onClick={() => void signOutEverywhere()}>
                <LogOut/>
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="shell">
        {!session && <SignIn notice={signOutReason() ?? signInError ?? undefined} />}
        {session && route.page === "cluster" && <ClusterView key={route.clusterId} clusterId={route.clusterId} />}
        {session && route.page === "account" && <AccountView key={route.accountId} accountId={route.accountId} />}
        {session && route.page === "proposal" && <ProposalView key={route.proposalId} proposalId={route.proposalId} />}
        {session && route.page === "queue" && <ReviewQueue filters={queue} onChange={setQueue} />}
      </main>
    </div>
  );
}
