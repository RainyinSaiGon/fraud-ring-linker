import { GitFork } from "lucide-react";
import type { MergeProposal } from "../api";
import type { QueueState } from "./useQueue";
import { dateTime, percent, ruleLabel } from "../labels";

export function ProposalList({ state }: { state: QueueState<MergeProposal> }) {
  return (
    <section aria-labelledby="proposals-heading" className="queue-panel proposals">
      <h2 id="proposals-heading"><GitFork />Possible split rings</h2>
      <p className="muted">A new account links two clusters. Review the evidence before merging them.</p>
      {state.status === "loading" && <p role="status">Loading merge proposals…</p>}
      {state.status === "error" && (
        <p role="alert" className="error">
          Merge proposals could not be loaded: {state.message}
        </p>
      )}
      {state.status === "ready" && state.rows.length === 0 && (
        <p className="empty">No merge proposals waiting.</p>
      )}
      {state.status === "ready" && state.rows.length > 0 && (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">Merge proposals waiting for a decision</caption>
            <thead>
              <tr>
                <th scope="col">Clusters</th>
                <th scope="col" className="num">
                  Accounts
                </th>
                <th scope="col">Evidence</th>
                <th scope="col">Opened</th>
                <th scope="col">
                  <span className="visually-hidden">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {state.rows.map((proposal) => (
                <tr key={proposal.proposal_id}>
                  <td data-label="Clusters">
                    {clusterName(proposal.current_cluster_a)} ↔ {clusterName(proposal.current_cluster_b)}
                  </td>
                  <td data-label="Accounts" className="num">{proposal.account_ids_a.length + proposal.account_ids_b.length}</td>
                  <td data-label="Evidence">
                    <span><code>{proposal.trigger_account_id}</code> · {ruleLabel(proposal.rule)} ({percent(proposal.score)})</span>
                  </td>
                  <td data-label="Opened">{dateTime(proposal.proposed_at)}</td>
                  <td data-label="Action">
                    <a
                      href={`#/proposals/${proposal.proposal_id}`}
                      aria-label={`Review merge of ${clusterName(proposal.current_cluster_a)} and ${clusterName(proposal.current_cluster_b)}`}
                    >
                      Review
                    </a>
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

export function clusterName(clusterId: string | null): string {
  return clusterId ?? "unknown cluster";
}
