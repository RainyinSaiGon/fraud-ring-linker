import { Gavel } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, ApiError, type DecisionResult, type Outcome } from "../api";
import { DecidingAs } from "./DecidingAs";
import { canDecide } from "../auth";

interface Props {
  clusterId: string;
  accountCount: number;
  onDecided: (result: DecisionResult) => void;
}

/** Records an analyst's decision. The service records the signed-in analyst as who decided. */
export function DecisionForm(props: Props) {
  if (!canDecide()) {
    return (
      <div className="card">
        <h2><Gavel />Decision</h2>
        <p className="muted">Only analysts can decide. You can read everything here.</p>
      </div>
    );
  }
  return <DecisionFields {...props} />;
}

function DecisionFields({ clusterId, accountCount, onDecided }: Props) {
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = pending === null;

  async function decide(outcome: Outcome) {
    setPending(outcome);
    setError(null);
    try {
      onDecided(await api.decide(clusterId, outcome, note));
      setNote("");
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "The decision was not saved.");
    } finally {
      setPending(null);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
  }

  return (
    <form className="card" onSubmit={submit} aria-labelledby="decision-heading">
      <h2 id="decision-heading"><Gavel />Decision</h2>
      <p className="muted">{accountCount === 1 ? "Applies to this account only." : `Applies to all ${accountCount} accounts in this cluster.`}</p>
      <DecidingAs />
      <label htmlFor="note">Note (optional)</label>
      <textarea id="note" rows={3} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="button" className="button danger" disabled={!ready} onClick={() => void decide("CONFIRMED_FRAUD")}>
          {pending === "CONFIRMED_FRAUD" ? "Saving…" : "Confirm fraud"}
        </button>
        <button type="button" className="button secondary" disabled={!ready} onClick={() => void decide("NOT_FRAUD")}>
          {pending === "NOT_FRAUD" ? "Saving…" : "Not fraud"}
        </button>
      </div>
    </form>
  );
}
