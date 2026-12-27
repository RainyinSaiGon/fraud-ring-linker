import { ShieldAlert } from "lucide-react";
import type { TakeoverSummary } from "../api";
import type { QueueState } from "./useQueue";
import { Meter } from "./QueueVisuals";
import { dateTime } from "../labels";

export function TakeoverList({ state }: { state: QueueState<TakeoverSummary> }) {
  return (
    <section aria-labelledby="takeovers-heading" className="queue-panel takeovers">
      <h2 id="takeovers-heading"><ShieldAlert />Possible takeovers</h2>
      <p className="muted">Review unusual logins, new devices and impossible travel before asking a customer to verify again.</p>
      {state.status === "loading" && <p role="status">Loading possible takeovers…</p>}
      {state.status === "error" && (
        <p role="alert" className="error">
          Possible takeovers could not be loaded: {state.message}
        </p>
      )}
      {state.status === "ready" && state.rows.length === 0 && (
        <p className="empty">No possible takeovers waiting.</p>
      )}
      {state.status === "ready" && state.rows.length > 0 && (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">Possible takeovers waiting for review</caption>
            <thead>
              <tr>
                <th scope="col">Account</th>
                <th scope="col" className="num">
                  Takeover score
                </th>
                <th scope="col">Signals</th>
                <th scope="col">Flagged</th>
              </tr>
            </thead>
            <tbody>
              {state.rows.map((takeover) => (
                <tr key={takeover.account_id}>
                  <td data-label="Account" className="nowrap">
                    <a href={`#/accounts/${encodeURIComponent(takeover.account_id)}`}
                       aria-label={`Review account ${takeover.account_id}`}>
                      <code>{takeover.account_id}</code>
                    </a>
                  </td>
                  <td data-label="Takeover score" className="num"><Meter score={takeover.takeover_score} /></td>
                  <td data-label="Signals">{takeover.takeover_reasons.map((reason) => reason.description).join(", ")}</td>
                  <td data-label="Flagged">{takeover.flagged_at ? dateTime(takeover.flagged_at) : "Just now"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
