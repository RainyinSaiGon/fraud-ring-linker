import { useCallback, useRef, useState } from "react";
import { api, type ClusterSort, type ClusterSummary } from "../api";
import { RefreshCw, Search, ChevronLeft, ArrowUpRight, ChartNoAxesColumn, ChevronRight, Layers, Network, ShieldAlert, ArrowRightLeft, GitFork } from "lucide-react";
import { Meter, QueueArt, queueNames, type QueueKey } from "./QueueVisuals";
import { useQueue, type QueueState } from "./useQueue";
import { MuleList } from "./MuleList";
import { ProposalList } from "./ProposalList";
import { TakeoverList } from "./TakeoverList";
import { RiskBadge } from "./RiskBadge";

const icons = { clusters: Network, takeovers: ShieldAlert, mules: ArrowRightLeft, proposals: GitFork };
const PAGE_SIZE = 10;
const listLimit = 100;
const loadTakeovers = (signal: AbortSignal) => api.takeovers(listLimit, signal);
const loadMules = (signal: AbortSignal) => api.mules(listLimit, signal);
const loadProposals = (signal: AbortSignal) => api.proposals("OPEN", listLimit, signal);

type Filters = { queue: "all" | QueueKey; search: string; sort: ClusterSort; offset: number };
export const initialQueue: Filters = { queue: "all", search: "", sort: "SIZE", offset: 0 };
type Props = { filters: Filters; onChange: (next: Filters) => void };

function countLabel(state: QueueState<unknown>, offset = 0, pageSize = listLimit) {
  if (state.status === "loading") return "…";
  if (state.status === "error") return "—";
  const count = state.rows.length;
  if (!count && offset) return "—";
  if (count > pageSize || (count === listLimit && pageSize === listLimit)) return `${offset + pageSize}+`;
  return String(offset + count);
}

export function ReviewQueue({ filters, onChange }: Props) {
  const [reloads, setReloads] = useState(0);
  const show = (key: QueueKey) => filters.queue === "all" || filters.queue === key;
  const visible = show("clusters");
  const query = visible ? filters.search.trim() : "";
  const offset = filters.offset;
  const sort = filters.sort;
  // The extra row tells us when to show Next without a full queue scan.
  const loadClusters = useCallback((signal: AbortSignal) =>
    api.reviewQueue(PAGE_SIZE + 1, visible ? offset : 0, sort, query, signal),
  [visible, sort, query, offset]);
  const clusters = useQueue(loadClusters, reloads, query ? 300 : 0);
  const takeovers = useQueue(loadTakeovers, reloads);
  const mules = useQueue(loadMules, reloads);
  const proposals = useQueue(loadProposals, reloads);
  const counts = {
    clusters: countLabel(clusters, visible ? offset : 0, PAGE_SIZE),
    takeovers: countLabel(takeovers),
    mules: countLabel(mules),
    proposals: countLabel(proposals),
  };
  const refreshing = [clusters, takeovers, mules, proposals].some((s) => s.status === "loading");

  return (
    <section aria-labelledby="queue-heading" className="queue">
      <div className="section-head">
        <h1 id="queue-heading">Review queue</h1>
        <div className="queue-actions">
          <button type="button" className="button secondary" aria-pressed={filters.queue === "all"}
                  onClick={() => onChange({ ...filters, queue: "all" })}>
            <Layers /> All queues
          </button>
          <button type="button" className="button secondary refresh" aria-label="Refresh" title="Refresh"
                  aria-busy={refreshing} onClick={() => setReloads((count) => count + 1)}>
            <RefreshCw /><span>Refresh</span>
          </button>
        </div>
      </div>
      <div className="queue-switch" role="group" aria-label="Filter queues">
        {(Object.keys(queueNames) as QueueKey[]).map((key) => {
          const Symbol = icons[key];
          const label = query && key === "clusters" ? "Matching clusters" : queueNames[key];
          const active = filters.queue === key;
          return (
            <button key={key} type="button" className={key} aria-pressed={active}
                    aria-label={queueNames[key]} aria-describedby={key + "-total"}
                    onClick={() => onChange({ ...filters, queue: active ? "all" : key })}>
              <span className="queue-name"><Symbol />{label}</span>
              <span className="queue-number" id={key + "-total"}>{counts[key]}</span>
              <QueueArt kind={key} />
              <ArrowUpRight className="tile-arrow" />
            </button>
          );
        })}
      </div>
      {visible && <ClusterList filters={filters} onChange={onChange} state={clusters} />}
      {show("takeovers") && <TakeoverList state={takeovers} />}
      {show("mules") && <MuleList state={mules} />}
      {show("proposals") && <ProposalList state={proposals} />}
    </section>
  );
}

function ClusterList({ filters, onChange, state }: Props & { state: QueueState<ClusterSummary> }) {
  const { search, sort, offset } = filters;
  const heading = useRef<HTMLHeadingElement>(null);

  function page(nextOffset: number) {
    onChange({ ...filters, offset: nextOffset });
    heading.current?.focus();
  }

  const rows = state.status === "ready" ? state.rows.slice(0, PAGE_SIZE) : [];
  const more = state.status === "ready" && state.rows.length > PAGE_SIZE;

  return (
    <section aria-labelledby="clusters-heading" className="queue-panel clusters">
      <div className="cluster-tools">
        <h2 id="clusters-heading" ref={heading} tabIndex={-1}><Network />Linked clusters</h2>
        <div className="search">
          <Search />
          <input type="search" aria-label="Search by cluster or account ID" placeholder="Search cluster or account ID"
                 maxLength={128} value={search}
                 onChange={(e) => onChange({ ...filters, search: e.target.value, offset: 0 })} />
        </div>
        <div className="sort">
          <ChartNoAxesColumn />
          <select aria-label="Sort clusters" value={sort}
                  onChange={(e) => onChange({ ...filters, sort: e.target.value as ClusterSort, offset: 0 })}>
            <option value="SIZE">Largest first</option>
            <option value="CONFIDENCE">Highest confidence</option>
          </select>
        </div>
      </div>
      {state.status === "loading" ? <p role="status">Loading clusters…</p> : state.status === "error" ? (
        <p role="alert" className="error">{state.message}</p>
      ) : rows.length === 0 ? (
        <div className="empty">
          {offset > 0 ? "No clusters left on this page." : search.trim() ? "No matching clusters." : "Nothing to review. New linked clusters appear here."}
          {(search.trim() || offset > 0) && (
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
                <th scope="col">Review reason</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((cluster) => (
                <tr key={cluster.cluster_id}>
                  <td data-label="Cluster">
                    <a className="cluster-link" href={`#/clusters/${cluster.cluster_id}`}>
                      <Network />{cluster.cluster_id}
                    </a>
                  </td>
                  <td data-label="Accounts">{cluster.size}</td>
                  <td data-label="Confidence">
                    <Meter score={cluster.confidence} />
                  </td>
                  <td data-label="Reason">{cluster.reason.replace(/^Linked to (\d+) other account\(s\); not reviewed yet\.$/,
                      (_, n) => `Linked to ${n} other account${n === "1" ? "" : "s"}`)}</td>
                  <td data-label="Action"><span className="row-status"><RiskBadge action={cluster.risk_action} /><ChevronRight /></span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(more || offset > 0) && (
        <div className="pagination">
          <span aria-live="polite">Page {1 + offset / PAGE_SIZE}</span>
          <button className="button secondary" disabled={state.status === "loading" || !offset}
                  onClick={() => page(offset - PAGE_SIZE)}>
            <ChevronLeft /> Previous
          </button>
          <button className="button secondary" disabled={state.status === "loading" || !more}
                  onClick={() => page(offset + PAGE_SIZE)}>
            Next <ChevronRight />
          </button>
        </div>
      )}
    </section>
  );
}
