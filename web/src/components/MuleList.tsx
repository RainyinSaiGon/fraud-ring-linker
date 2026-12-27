import { ArrowRightLeft } from "lucide-react";
import type { MuleSummary } from "../api";
import type { QueueState } from "./useQueue";
import { Meter } from "./QueueVisuals";
import { dateTime } from "../labels";

export function MuleList({ state }: { state: QueueState<MuleSummary> }) {
  return (
    <section aria-labelledby="mules-heading" className="queue-panel mules">
      <h2 id="mules-heading"><ArrowRightLeft />Possible mules</h2>
      <p className="muted">Look for unrelated payers and money moving straight out of an account.</p>
      {state.status === "loading" && <p role="status">Loading possible mules…</p>}
      {state.status === "error" && (
        <p role="alert" className="error">
          Possible mules could not be loaded: {state.message}
        </p>
      )}
      {state.status === "ready" && state.rows.length === 0 && <p className="empty">No possible mules waiting.</p>}
      {state.status === "ready" && state.rows.length > 0 && (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">Possible mules waiting for review</caption>
            <thead>
              <tr>
                <th scope="col">Account</th>
                <th scope="col" className="num">
                  Mule score
                </th>
                <th scope="col">Signals</th>
                <th scope="col">Flagged</th>
                <th scope="col">Cluster</th>
              </tr>
            </thead>
            <tbody>
              {state.rows.map((mule) => (
                <tr key={mule.account_id}>
                  <td data-label="Account" className="nowrap">
                    <code>{mule.account_id}</code>
                  </td>
                  <td data-label="Mule score" className="num"><Meter score={mule.mule_score} /></td>
                  <td data-label="Signals">{mule.mule_reasons.map((reason) => reason.description).join(", ")}</td>
                  <td data-label="Flagged">{mule.flagged_at ? dateTime(mule.flagged_at) : "Just now"}</td>
                  <td data-label="Cluster">
                    <span>
                      <a
                        href={`#/clusters/${mule.cluster_id}`}
                        aria-label={`Review ${mule.account_id} in cluster ${mule.cluster_id}`}
                      >
                        {mule.cluster_id}
                      </a>
                      {mule.cluster_size > 1 && <span className="muted small"> ({mule.cluster_size} accounts)</span>}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
