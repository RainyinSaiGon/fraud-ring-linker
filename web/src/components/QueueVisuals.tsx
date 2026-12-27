import { memo } from "react";
import { percent } from "../labels";

export const queueNames = {
  clusters: "Linked clusters",
  takeovers: "Takeovers",
  mules: "Mules",
  proposals: "Split rings",
};

export type QueueKey = keyof typeof queueNames;

// Each queue has a distinct wire shape, independent of its live count.
export const QueueArt = memo(function QueueArt({ kind }: { kind: QueueKey }) {
  return (
    <svg viewBox="0 0 140 112" fill="none" stroke="currentColor" strokeWidth=".85" className="queue-art" aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => {
        const t = i / 35;
        switch (kind) {
          case "clusters":
            return <ellipse key={i} cx="70" cy="56" rx="54" ry={21 + 12*t} transform={`rotate(${i * 5} 70 56)`} />;
          case "takeovers":
            return <rect key={i} x="35" y="21" width="70" height="70" rx={4 + 17*t}
                         transform={`translate(${t*34-17} ${12-24*t}) rotate(${-52 + 124*t} 70 56)`} />;
          case "mules":
            return <path key={i} d={`M8 ${74 - 40*t} C42 ${165 - 145*t} 92 ${-60 + 143*t} 132 ${38 + 40*t}`} />;
          case "proposals":
            return <ellipse key={i} cx={i % 2 ? 91 : 49} cy="56" rx={21 + 8*t} ry="43"
                            transform={`rotate(${70*t - 14} ${i % 2 ? 91 : 49} 56)`} />;
        }
      })}
    </svg>
  );
});

export function Meter({ score }: { score: number }) {
  return (
    <span className="confidence">
      <span aria-hidden="true"><i style={{ width: percent(score) }} /></span>
      {percent(score)}
    </span>
  );
}
