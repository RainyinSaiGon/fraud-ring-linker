import { CaseError, CaseNav } from "./CaseHeader";
import { Network, CalendarDays, Gauge, ScanFace, History } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type AccountDetail, type AuditEvent, type Login, type TakeoverReason } from "../api";
import { dateTime, describeEvent, percent, place, takeoverMark } from "../labels";
import { ContactDetails } from "./ContactDetails";
import { RiskBadge } from "./RiskBadge";
import { TakeoverDecisionForm } from "./TakeoverDecisionForm";

interface Loaded {
  account: AccountDetail;
  logins: Login[];
  audit: AuditEvent[];
}

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: Loaded };

/**
 * One account: its own action, its login signals and recent logins, and the
 * takeover decision. A takeover is about one customer, so this page acts on
 * this account only.
 */
export function AccountView({ accountId }: { accountId: string }) {
  const [state, setState] = useState<State>({ status: "loading" });

  const load = useCallback(async () => {
    try {
      const [account, logins, audit] = await Promise.all([
        api.account(accountId),
        api.logins(accountId),
        api.accountAudit(accountId),
      ]);
      setState({ status: "ready", data: { account, logins, audit } });
    } catch (error) {
      const message =
        error instanceof ApiError && error.status === 404
          ? `Account ${accountId} not found.`
          : error instanceof ApiError
            ? error.message
            : "Something went wrong.";
      setState({ status: "error", message });
    }
  }, [accountId]);

  useEffect(() => {
    setState({ status: "loading" });
    void load();
  }, [load]);

  if (state.status === "loading") return <p role="status">Loading account {accountId}…</p>;
  if (state.status === "error") return <CaseError message={state.message} />;

  const { account, logins, audit } = state.data;
  return (
    <section className="case takeovers" aria-labelledby="account-heading">
      <CaseNav />
      <div className="section-head">
        <h1 id="account-heading">Account {account.account_id}</h1>
        <RiskBadge action={account.risk_action} />
      </div>
      <p className="reason" data-testid="reason">
        {account.reason}
      </p>
      <dl className="facts">
        <div>
          <dt><Network />Cluster</dt>
          <dd>
            <a href={`#/clusters/${account.cluster_id}`}>{account.cluster_id}</a>
            <span className="muted small"> ({account.cluster_size} account{account.cluster_size === 1 ? "" : "s"})</span>
          </dd>
        </div>
        <div>
          <dt><CalendarDays />Signed up</dt>
          <dd>{dateTime(account.created_at)}</dd>
        </div>
        <div>
          <dt><Gauge />Takeover score</dt>
          <dd>{percent(account.takeover_score)}</dd>
        </div>
      </dl>

      <div className="grid">
        <div className="stack">
          <div className="card" aria-labelledby="signals-heading">
            <div className="link-accounts">
              <h2 id="signals-heading"><ScanFace />Login signals</h2>
              {account.takeover_flagged ? (
                <span className="badge badge-review">Possible takeover</span>
              ) : (
                <span className="badge badge-neutral">Not flagged</span>
              )}
            </div>
            {account.takeover_reasons.length > 0 ? (
              <ul className="chips" aria-label="Takeover signals">
                {account.takeover_reasons.map((reason) => (
                  <li key={reason.code} className="chip">
                    {reason.description}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">No takeover signals.</p>
            )}
            <Logins accountId={account.account_id} logins={logins} reasons={account.takeover_reasons} />
          </div>
        </div>

        <div className="side">
          <ContactDetails
            accountId={account.account_id}
            email={account.email}
            ip={account.ip}
            onRevealed={() => void api.accountAudit(accountId).then((audit) =>
              setState((s) => (s.status === "ready" ? { status: "ready", data: { ...s.data, audit } } : s)),
            )}
          />
          <div id="case-actions" tabIndex={-1}>
            <TakeoverDecisionForm
              accountId={account.account_id}
              clusterSize={account.cluster_size}
              onDecided={() => void load()}
            />
          </div>
          <div className="card">
            <h2><History />History</h2>
            {audit.length === 0 ? (
              <p className="muted">No activity yet.</p>
            ) : (
              <ol className="history">
                {audit.map((event) => (
                  <li key={event.event_id}>
                    <span className="when">{dateTime(event.occurred_at)}</span>
                    <span>{describeEvent(event)}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Logins newest first. Each signal is shown in words next to the login that
 * showed it, so nothing depends on colour.
 */
function Logins({ accountId, logins, reasons }: { accountId: string; logins: Login[]; reasons: TakeoverReason[] }) {
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const marksAt = new Map<number, TakeoverReason[]>();
  for (const reason of reasons) {
    const at = Date.parse(reason.at);
    marksAt.set(at, [...(marksAt.get(at) ?? []), reason]);
  }
  const flagged = logins.filter(login => marksAt.has(Date.parse(login.occurred_at)));
  const filtered = flaggedOnly && flagged.length > 0;
  return (
    <>
      <div className="section-head login-tools">
        <h3>Recent logins</h3>
        {flagged.length > 0 && (
          <button className="button secondary" aria-pressed={filtered} onClick={() => setFlaggedOnly(!filtered)}>
            Flagged only ({flagged.length})
          </button>
        )}
      </div>
      {logins.length === 0 ? <p className="muted">No logins yet.</p> : (
        <div className="table-wrap transfers">
          <table>
            <caption className="visually-hidden">Recent logins of {accountId}</caption>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Device</th>
                <th scope="col">Place</th>
                <th scope="col">Result</th>
                <th scope="col">Signals</th>
              </tr>
            </thead>
            <tbody>
              {(filtered ? flagged : logins).map((login) => {
                const marks = marksAt.get(Date.parse(login.occurred_at)) ?? [];
                return (
                  <tr key={login.login_id} className={marks.length > 0 ? "flagged-row" : undefined}>
                    <td data-label="When">{dateTime(login.occurred_at)}</td>
                    <td data-label="Device">{login.device_id ? <code>{login.device_id}</code> : <span className="muted">Unknown</span>}</td>
                    <td data-label="Place">{place(login.latitude, login.longitude)}</td>
                    <td data-label="Result"><span className={login.success ? "positive" : "negative"}>{login.success ? "Success" : "Failed"}</span></td>
                    <td data-label="Signals" className={marks.length ? undefined : "unmarked"}>
                      <span>{marks.map((reason) => (
                        <span key={reason.code} className="mark">
                          {takeoverMark(reason.code)}
                          {reason.code === "impossible_travel" && `: ${reason.description}`}
                        </span>
                      ))}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
