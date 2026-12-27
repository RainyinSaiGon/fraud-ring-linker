import { LinkMap } from "./LinkMap";
import { CaseError, CaseNav } from "./CaseHeader";
import { UsersRound, Gauge, Gavel, Network, History } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type AuditEvent, type ClusterDetail, type Decision } from "../api";
import { dateTime, describeEvent, percent, ruleLabel, signalLabel } from "../labels";
import { DecisionForm } from "./DecisionForm";
import { MoneyMovement } from "./MoneyMovement";
import { RiskBadge } from "./RiskBadge";

interface Loaded {
  cluster: ClusterDetail;
  decisions: Decision[];
  audit: AuditEvent[];
}

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: Loaded };

/** One cluster: who is in it, what links them, the recommended action, and its history. */
export function ClusterView({ clusterId }: { clusterId: string }) {
  const [member, setMember] = useState("");
  const [linkLimit, setLinkLimit] = useState(10);
  const [state, setState] = useState<State>({ status: "loading" });

  const load = useCallback(async () => {
    try {
      const [cluster, decisions, audit] = await Promise.all([
        api.cluster(clusterId),
        api.decisions(clusterId),
        api.audit(clusterId),
      ]);
      setState({ status: "ready", data: { cluster, decisions, audit } });
    } catch (error) {
      const message =
        error instanceof ApiError && error.status === 404
          ? `Cluster ${clusterId} not found.`
          : error instanceof ApiError
            ? error.message
            : "Something went wrong.";
      setState({ status: "error", message });
    }
  }, [clusterId]);

  useEffect(() => {
    setState({ status: "loading" });
    void load();
  }, [load]);

  if (state.status === "loading") return <p role="status">Loading cluster {clusterId}…</p>;
  if (state.status === "error") return <CaseError message={state.message} />;

  const { cluster, decisions, audit } = state.data;
  function filterByAccount(id: string) {
    setMember(id);
    setLinkLimit(10);
  }
  const links = member
    ? cluster.links.filter((link) => link.account_a === member || link.account_b === member)
    : cluster.links;
  return (
    <section className={cluster.size === 1 && cluster.mule_scores.length ? "case mules" : "case clusters"} aria-labelledby="cluster-heading">
      <CaseNav />
      <div className="section-head">
        <h1 id="cluster-heading">Cluster {cluster.cluster_id}</h1>
        <RiskBadge action={cluster.risk_action} />
      </div>
      <p className="reason" data-testid="reason">
        {cluster.reason}
      </p>
      <dl className="facts">
        <div>
          <dt><UsersRound />Accounts</dt>
          <dd>{cluster.size}</dd>
        </div>
        <div>
          <dt><Gauge />Confidence</dt>
          <dd>{percent(cluster.confidence)}</dd>
        </div>
        <div>
          <dt><Gavel />Last decision</dt>
          <dd>
            {cluster.latest_decision
              ? `${cluster.latest_decision.outcome === "CONFIRMED_FRAUD" ? "Fraud" : "Not fraud"} by ${cluster.latest_decision.analyst}`
              : "None yet"}
          </dd>
        </div>
      </dl>

      <div className="grid">
        <div className="stack">
          <div className="card">
            <h2><Network />Why these accounts are linked</h2>
            <LinkMap cluster={cluster} member={member} onSelect={filterByAccount} />
            {cluster.size > 2 && cluster.links.length > 0 && (
              <div className="evidence-filter">
                <select aria-label="Filter links by account" value={member} onChange={(event) => filterByAccount(event.target.value)}>
                  <option value="">All accounts</option>
                  {cluster.account_ids.map((id) => <option key={id} value={id}>{id}</option>)}
                </select>
                <span className="small muted" aria-live="polite">
                  {Math.min(links.length, linkLimit)} of {links.length} {links.length === 1 ? "link" : "links"}
                </span>
              </div>
            )}
            {links.length === 0 ? (
              <p className="muted">
                {cluster.size === 1 ? "This account is not linked to any other." : "No pairwise evidence in the returned links."}
              </p>
            ) : (
              <ul className="links">
                {links.slice(0, linkLimit).map((link) => (
                  <li key={`${link.account_a}/${link.account_b}`}>
                    <div className="link-accounts">
                      <code>{link.account_a}</code> ↔ <code>{link.account_b}</code>
                      <span className="score">{percent(link.score)}</span>
                    </div>
                    <div className="link-rule">{ruleLabel(link.rule)}</div>
                    <ul className="chips" aria-label="Shared signals">
                      {link.shared_signals.map((signal) => (
                        <li key={signal} className="chip">
                          {signalLabel(signal)}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
            {links.length > linkLimit && (
              <button className="button secondary" type="button" onClick={() => setLinkLimit(linkLimit + 10)}>
                Show more links
              </button>
            )}
            {cluster.links_truncated && (
              <p className="muted">Large cluster: only links between the first members are shown.</p>
            )}
            <h3>Accounts</h3>
            <ul className="accounts">
              {cluster.account_ids.map((id) => (
                <li key={id}>
                  <a href={`#/accounts/${encodeURIComponent(id)}`} aria-label={`Open account ${id}`}>
                    <code>{id}</code>
                  </a>
                </li>
              ))}
            </ul>
            {cluster.account_ids_truncated && <p className="muted">List shortened; {cluster.size} accounts in total.</p>}
          </div>
          <MoneyMovement scores={cluster.mule_scores} />
        </div>

        <div className="side" id="case-actions" tabIndex={-1}>
          <DecisionForm
            clusterId={cluster.cluster_id}
            accountCount={cluster.size}
            onDecided={() => void load()}
          />
          <div className="card">
            <h2><History />History</h2>
            {decisions.length === 0 && audit.length === 0 ? (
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
