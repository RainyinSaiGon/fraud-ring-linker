import { useState } from "react";
import { ArrowRight, Activity, RotateCcw } from "lucide-react";
import { RingArt } from "./RingArt";
import { signIn } from "../auth";
import { oidcConfigured, startSignIn } from "../oidc";
import { PasteToken } from "./PasteToken";

/** Sign-in: through the identity provider, plus a paste-a-token form in development builds. */
export function SignIn({ notice }: { notice?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function go() {
    setPending(true);
    setError(null);
    try {
      await startSignIn();
    } catch {
      setError("Can't reach the identity provider. Try again.");
      setPending(false);
    }
  }

  return (
    <div className="entry">
      <RingArt />
      <div className="entry-copy">
        <span className="eyebrow"><Activity />Analyst workspace</span>
        {import.meta.env.DEV && import.meta.env.VITE_SYNTHETIC_DEMO ? (
          <DemoSignIn notice={notice} />
        ) : (
          <section className="sign-in" aria-labelledby="sign-in-title">
            <h1 id="sign-in-title">Sign in</h1>
            {notice && <p role="status">{notice}</p>}
            {oidcConfigured ? (
              <>
                <p className="muted">You'll sign in with your organisation's account, then come back here.</p>
                {error && (
                  <p role="alert" className="error">
                    {error}
                  </p>
                )}
                <button type="button" className="button primary" disabled={pending} onClick={() => void go()}>
                  {pending ? "Opening sign-in…" : "Sign in through your identity provider"}
                </button>
              </>
            ) : (
              !import.meta.env.DEV && (
                <p role="alert" className="error">
                  Sign-in isn't set up for this build. Build it with VITE_OIDC_ISSUER and VITE_OIDC_CLIENT_ID.
                </p>
              )
            )}
            {import.meta.env.DEV && <PasteToken />}
          </section>
        )}
      </div>
    </div>
  );
}

function DemoSignIn({ notice }: { notice?: string }) {
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);

  async function open() {
    setPending(true);
    setError(false);
    try {
      const response = await fetch("/demo/session", { method: "POST", headers: { "X-Demo": "1" } });
      if (!response.ok || "error" in signIn(await response.text())) setError(true);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="sign-in">
      <h1>Fraud ring<br/><em>review.</em></h1>
      <p className="lead">Follow the connections between accounts, investigate suspicious activity and decide which cases need action.</p>
      {notice && <p role="status">{notice}</p>}
      {error && <p className="error" role="alert">Could not start a demo session. Try again.</p>}
      <button type="button" className="button primary" disabled={pending} onClick={() => void open()}>
        {pending ? "Opening…" : "Open demo queue"} <ArrowRight />
      </button>
      <p className="demo-note"><RotateCcw/> Cases reset when the demo restarts.</p>
    </section>
  );
}
