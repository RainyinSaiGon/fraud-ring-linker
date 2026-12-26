import { useEffect, useRef, useState } from "react";
import { api, ApiError, type ClusterSort, type ClusterSummary } from "../api";
import { percent } from "../labels";
import { Icon } from "./Icon";
import { MuleList } from "./MuleList";
import { ProposalList } from "./ProposalList";
import { TakeoverList } from "./TakeoverList";
import { RiskBadge } from "./RiskBadge";

const queues = {
  all: "All queues",
  clusters: "Linked clusters",
  takeovers: "Takeovers",
  mules: "Mules",
  proposals: "Split rings",
} as const;

type Filters = { queue: keyof typeof queues; search: string; sort: ClusterSort; offset: number };
export const initialQueue: Filters = { queue: "all", search: "", sort: "SIZE", offset: 0 };
type Props = { filters: Filters; onChange: (next: Filters) => void };

export function ReviewQueue({ filters, onChange }: Props) {
  const [reloads, setReloads] = useState(0);
  const show = (queue: Filters["queue"]) => filters.queue === "all" || filters.queue === queue;

  return (
    <section aria-labelledby="queue-heading" className="queue">
      <div className="section-head">
        <h1 id="queue-heading">Review queue</h1>
        <button type="button" className="button secondary" onClick={() => setReloads((count) => count + 1)}>
          <Icon name="refresh" /> Refresh
        </button>
      </div>
      <div className="queue-switch" role="group" aria-label="Filter queues">
        {(Object.keys(queues) as Filters["queue"][]).map((key) => (
          <button key={key} type="button" aria-pressed={filters.queue === key}
                  onClick={() => onChange({ ...filters, queue: key })}>
            <Icon name={key} /> {queues[key]}
          </button>
        ))}
      </div>
      {show("clusters") && <ClusterList filters={filters} onChange={onChange} reloadToken={reloads} />}
      {show("takeovers") && <TakeoverList reloadToken={reloads} />}
      {show("mules") && <MuleList reloadToken={reloads} />}
      {show("proposals") && <ProposalList reloadToken={reloads} />}
    </section>
  );
}

const PAGE_SIZE = 10;
type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; clusters: ClusterSummary[] };

function ClusterList({ filters, onChange, reloadToken }: Props & { reloadToken: number }) {
  const { search, sort, offset } = filters;
  const [state, setState] = useState<State>({ status: "loading" });
  const [query, setQuery] = useState(search.trim());
  const heading = useRef<HTMLHeadingElement>(null);

  function page(nextOffset: number) {
    onChange({ ...filters, offset: nextOffset });
    heading.current?.focus();
  }

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (query !== search.trim()) return;
    const controller = new AbortController();
    setState({ status: "loading" });
    // One extra item tells us if there is another page without a full queue count.
    api.reviewQueue(PAGE_SIZE + 1, offset, sort, query, controller.signal).then(
      (clusters) => {
        if (!controller.signal.aborted) setState({ status: "ready", clusters });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ status: "error", message: error instanceof ApiError ? error.message : "Something went wrong." });
        }
      },
    );
    return () => controller.abort();
  }, [query, search, sort, offset, reloadToken]);

  const loading = state.status === "loading" || query !== search.trim();
  const rows = state.status === "ready" ? state.clusters.slice(0, PAGE_SIZE) : [];
  const more = state.status === "ready" && state.clusters.length > PAGE_SIZE;

  return (
    <section aria-labelledby="clusters-heading" className="queue-panel">
      <div className="cluster-tools">
        <h2 id="clusters-heading" ref={heading} tabIndex={-1}>Linked clusters</h2>
        <div className="search">
          <Icon name="search" />
          <input type="search" aria-label="Search by cluster or account ID" placeholder="Cluster or account ID"
                 maxLength={128} value={search}
                 onChange={(e) => onChange({ ...filters, search: e.target.value, offset: 0 })} />
        </div>
        <select aria-label="Sort clusters" value={sort}
                onChange={(e) => onChange({ ...filters, sort: e.target.value as ClusterSort, offset: 0 })}>
          <option value="SIZE">Largest first</option>
          <option value="CONFIDENCE">Highest confidence</option>
        </select>
      </div>
      {loading ? <p role="status">Loading clusters…</p> : state.status === "error" ? (
        <p role="alert" className="error">{state.message}</p>
      ) : rows.length === 0 ? (
        <div className="empty">
          {offset > 0 ? "No clusters left on this page." : query ? "No matching clusters." : "Nothing to review. New linked clusters appear here."}
          {(query || offset > 0) && (
            <button className="link-button" onClick={() => onChange({ ...filters, search: "", offset: 0 })}>
              Show all clusters
            </button>
          )}
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">Clusters waiting for review</caption>
            <thead>
              <tr>
                <th scope="col">Cluster</th>
                <th scope="col">Accounts</th>
                <th scope="col">Confidence</th>
                <th scope="col">Why it is here</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((cluster) => (
                <tr key={cluster.cluster_id}>
                  <td data-label="Cluster">
                    <a className="cluster-link" href={`#/clusters/${cluster.cluster_id}`}>
                      {cluster.cluster_id}<Icon name="next" />
                    </a>
                  </td>
                  <td data-label="Accounts">{cluster.size}</td>
                  <td data-label="Confidence">
                    <span className="confidence">
                      <span aria-hidden="true"><i style={{ width: percent(cluster.confidence) }} /></span>
                      {percent(cluster.confidence)}
                    </span>
                  </td>
                  <td data-label="Reason">{cluster.reason}</td>
                  <td data-label="Action"><RiskBadge action={cluster.risk_action} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(more || offset > 0) && (
        <div className="pagination">
          <span aria-live="polite">Page {1 + offset / PAGE_SIZE}</span>
          <button className="button secondary" disabled={loading || !offset}
                  onClick={() => page(offset - PAGE_SIZE)}>
            <Icon name="previous" /> Previous
          </button>
          <button className="button secondary" disabled={loading || !more}
                  onClick={() => page(offset + PAGE_SIZE)}>
            Next <Icon name="next" />
          </button>
        </div>
      )}
    </section>
  );
}
