import { ArrowDown, FileSearch } from "lucide-react";

export function CaseError({ message }: { message: string }) {
  return (
    <section className="case-error card">
      <FileSearch />
      <h1>Case unavailable</h1>
      <p role="alert">{message}</p>
      <a className="button secondary" href="#/">Back to the review queue</a>
    </section>
  );
}

export function CaseNav() {
  function jumpToDecision() {
    const actions = document.getElementById("case-actions");
    actions?.focus({ preventScroll: true });
    actions?.scrollIntoView({ block: "start" });
  }

  return (
    <nav className="case-nav">
      <a href="#/" className="back">← Review queue</a>
      <button className="link-button" onClick={jumpToDecision}>
        Jump to decision <ArrowDown />
      </button>
    </nav>
  );
}
