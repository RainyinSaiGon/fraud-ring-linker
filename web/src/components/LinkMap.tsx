import { UserRound } from "lucide-react";
import type { ClusterDetail } from "../api";

interface Props {
  cluster: ClusterDetail;
  member: string;
  onSelect: (account: string) => void;
}

// The list and selector remain available for larger or incomplete networks.
export function LinkMap({ cluster, member, onSelect }: Props) {
  const ids = cluster.account_ids;
  if (ids.length < 3 || ids.length > 8 || cluster.account_ids_truncated ||
      cluster.links_truncated || !cluster.links.length) return null;

  const nodes = ids.map((id, index) => {
    const angle = 2 * Math.PI * index / ids.length;
    return { id, x: 50 + 34 * Math.sin(angle), y: 46 - 32 * Math.cos(angle) };
  });

  return (
    <>
      <div className="map-hint small">
        <span>Select an account to filter links.</span>
        {cluster.links.some(link => link.rule === "supporting_evidence_only") && (
          <span className="weak-key">Weak evidence</span>
        )}
      </div>
      <div className="network" role="group" aria-label="Filter evidence by selecting an account">
        <svg aria-hidden="true" width="100%" height="100%">
          {cluster.links.map(({ account_a, account_b, rule }) => {
            const a = nodes.find((node) => node.id === account_a);
            const b = nodes.find((node) => node.id === account_b);
            if (!a || !b) return null;
            return (
              <line key={a.id + "/" + b.id} x1={a.x + "%"} y1={a.y + "%"} x2={b.x + "%"} y2={b.y + "%"}
                    strokeDasharray={rule === "supporting_evidence_only" ? "5 5" : undefined}
                    opacity={!member ? .55 : member === a.id || member === b.id ? 1 : .1} />
            );
          })}
        </svg>
        {nodes.map(({ id, x, y }) => (
          <button type="button" key={id} style={{ left: x + "%", top: y + "%" }} title={id}
                  aria-label={"Filter links for " + id} aria-pressed={id === member}
                  onClick={() => onSelect(id === member ? "" : id)}>
            <UserRound /><code>{id}</code>
          </button>
        ))}
      </div>
    </>
  );
}
