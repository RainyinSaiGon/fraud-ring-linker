import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { api, ApiError } from "./api";
import { App, parseRoute } from "./App";
import { money, ruleLabel, signalLabel } from "./labels";
import {
  clusterDetail,
  decisionResult,
  mergeAcceptResult,
  mockFetch,
  muleScore,
  muleSummary,
  proposal,
  PROPOSAL_ID,
  queueItem,
  transferItem,
} from "./test/fakeApi";

describe("parseRoute", () => {
  it.each([
    ["", { page: "queue" }],
    ["#/", { page: "queue" }],
    ["#/clusters/c12", { page: "cluster", clusterId: "c12" }],
    ["#/clusters/../etc", { page: "queue" }],
    ["#/clusters/", { page: "queue" }],
    [`#/proposals/${PROPOSAL_ID}`, { page: "proposal", proposalId: PROPOSAL_ID }],
    ["#/proposals/not-a-uuid", { page: "queue" }],
  ])("%s", (hash, expected) => {
    expect(parseRoute(hash)).toEqual(expected);
  });
});

describe("review queue", () => {
  it("lists clusters waiting for review with links to each one", async () => {
    mockFetch({
      "/api/v1/clusters?": () => ({ body: [queueItem(), queueItem({ cluster_id: "c9", size: 2 })] }),
      "/api/v1/takeovers?": () => ({ body: [] }),
      "/api/v1/mules?": () => ({ body: [] }),
      "/api/v1/merge-proposals?": () => ({ body: [] }),
    });

    render(<App />);

    const table = await screen.findByRole("table", { name: "Clusters waiting for review" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(within(rows[1]!).getByRole("link", { name: "c7" })).toHaveAttribute("href", "#/clusters/c7");
    expect(within(rows[1]!).getByText("89%")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Needs review")).toBeInTheDocument();
  });

  it("pages through clusters and resets the offset on a new search or sort", async () => {
    const user = userEvent.setup();
    const page = Array.from({ length: 11 }, (_, i) => queueItem({ cluster_id: `c${i + 1}` }));
    const { calls } = mockFetch({
      "/api/v1/clusters?limit=11&offset=10": () => ({ body: [page[10]] }),
      "/api/v1/clusters?limit=11&offset=0&sort=CONFIDENCE&q=org%3A9": () => ({ body: [] }),
      "/api/v1/clusters?": () => ({ body: page }),
      "/api/v1/takeovers?": () => ({ body: [] }),
      "/api/v1/mules?": () => ({ body: [] }),
      "/api/v1/merge-proposals?": () => ({ body: [] }),
    });
    render(<App />);
    expect(await screen.findByText("c10")).toBeVisible();
    expect(screen.queryByText("c11")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("c11")).toBeVisible();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    await user.selectOptions(screen.getByLabelText("Sort clusters"), "CONFIDENCE");
    expect(await screen.findByText("Page 1")).toBeVisible();
    await user.type(screen.getByRole("searchbox"), "org:9");
    expect(await screen.findByText("No matching clusters.")).toBeVisible();
    await user.click(screen.getByText("Show all clusters"));
    expect(await screen.findByText("c1")).toBeVisible();
    expect(calls.filter((call) => call.url.includes("takeovers"))).toHaveLength(1);
  });

  it("cancels an outstanding cluster request when switching queues", async () => {
    const { fetchMock } = mockFetch({
      "/api/v1/clusters?": () => ({ body: [queueItem()] }),
      "/api/v1/takeovers?": () => ({ body: [] }),
      "/api/v1/mules?": () => ({ body: [] }),
      "/api/v1/merge-proposals?": () => ({ body: [] }),
    });
    fetchMock.mockImplementationOnce(() => new Promise(() => {}));
    render(<App />);
    const signal = fetchMock.mock.calls[0]![1]!.signal;
    expect(signal?.aborted).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Mules" }));
    expect(signal?.aborted).toBe(true);
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.getByText("No possible mules waiting.")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "All queues" }));
    expect(await screen.findByText("c7")).toBeVisible();
  });

  it("says so when there is nothing to review", async () => {
    mockFetch({ "/api/v1/clusters?": () => ({ body: [] }), "/api/v1/mules?": () => ({ body: [] }), "/api/v1/merge-proposals?": () => ({ body: [] }) });
    render(<App />);
    expect(await screen.findByText(/Nothing to review/)).toBeInTheDocument();
    expect(await screen.findByText("No merge proposals waiting.")).toBeInTheDocument();
  });

  it("shows the service's message when it is unavailable, and recovers on refresh", async () => {
    let up = false;
    mockFetch({
      "/api/v1/clusters?": () =>
        up ? { body: [queueItem()] } : { status: 503, body: { title: "Service unavailable", detail: "Linking is temporarily unavailable. Retry later." } },
      "/api/v1/takeovers?": () => ({ body: [] }),
      "/api/v1/mules?": () => ({ body: [] }),
      "/api/v1/merge-proposals?": () => ({ body: [] }),
    });
    render(<App />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Linking is temporarily unavailable");
    up = true;
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByRole("link", { name: "c7" })).toBeInTheDocument();
  });
});

describe("cluster page", () => {
  function routesFor(cluster = clusterDetail()) {
    return {
      "/api/v1/clusters/c7/decisions": (init?: RequestInit) =>
        init?.method === "POST" ? { status: 201, body: decisionResult("Ana") } : { body: [] },
      "/api/v1/clusters/c7": () => ({ body: cluster }),
      "/api/v1/audit-events": () => ({ body: [] }),
    };
  }

  it("explains why the accounts are linked in plain language", async () => {
    mockFetch(routesFor());
    window.location.hash = "#/clusters/c7";

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Cluster c7" })).toBeInTheDocument();
    expect(screen.getByText("Same payment card, rarely shared")).toBeInTheDocument();
    expect(screen.getByText("same card")).toBeInTheDocument();
    expect(screen.getByTestId("reason")).toHaveTextContent("not reviewed yet");
  });

  it("keeps the map and account selector in sync without narrowing a decision", async () => {
    const links = ["left", "right"].map((id) => ({
      ...clusterDetail().links[0]!, account_a: "hub", account_b: id,
    }));
    mockFetch(routesFor(clusterDetail({ size: 3, account_ids: ["hub", "left", "right"], links })));
    window.location.hash = "#/clusters/c7";
    render(<App />);
    const left = await screen.findByRole("button", { name: "Filter links for left" });
    await userEvent.click(left);
    expect(screen.getByLabelText("Filter links by account")).toHaveValue("left");
    expect(screen.getByText("1 of 1 link")).toBeVisible();
    expect(screen.getByText("Applies to all 3 accounts in this cluster.")).toBeVisible();
    await userEvent.click(left);
    expect(screen.getByText("2 of 2 links")).toBeVisible();
    await userEvent.selectOptions(screen.getByLabelText("Filter links by account"), "left");
    expect(left).toHaveAttribute("aria-pressed", "true");
  });

  it("limits long evidence lists and filters links without changing decision scope", async () => {
    const accounts = Array.from({ length: 12 }, (_, i) => `acc_${i}`);
    const links = accounts.slice(1).map((id) => ({
      ...clusterDetail().links[0]!, account_a: accounts[0]!, account_b: id,
    }));
    mockFetch(routesFor(clusterDetail({ size: accounts.length, account_ids: accounts, links })));
    window.location.hash = "#/clusters/c7";
    render(<App />);
    expect(await screen.findByText("10 of 11 links")).toBeVisible();
    expect(screen.queryByRole("button", { name: /Filter links for/ })).toBeNull();
    await userEvent.click(screen.getByText("Show more links"));
    expect(screen.getByText("11 of 11 links")).toBeVisible();
    await userEvent.selectOptions(screen.getByLabelText("Filter links by account"), "acc_5");
    expect(screen.getAllByText("same card")).toHaveLength(1);
    expect(screen.getByText("Applies to all 12 accounts in this cluster.")).toBeVisible();
  });

  it("decides as the signed-in analyst, with no name to type", async () => {
    const { calls } = mockFetch(routesFor());
    window.location.hash = "#/clusters/c7";
    render(<App />);
    const confirm = await screen.findByRole("button", { name: "Confirm fraud" });

    expect(confirm).toBeEnabled();
    expect(screen.queryByLabelText("Your name")).not.toBeInTheDocument();
    expect(screen.getByText("Deciding as").closest("p")).toHaveTextContent("Deciding as ana");
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("sends the decision and note without a name, then reloads the cluster", async () => {
    const { calls } = mockFetch(routesFor());
    window.location.hash = "#/clusters/c7";
    render(<App />);

    await userEvent.type(await screen.findByLabelText("Note (optional)"), "Same card on all three");
    await userEvent.click(screen.getByRole("button", { name: "Confirm fraud" }));

    await waitFor(() => expect(calls.filter((call) => call.method === "POST")).toHaveLength(1));
    const post = calls.find((call) => call.method === "POST")!;
    expect(post.url).toBe("/api/v1/clusters/c7/decisions");
    expect(post.body).toEqual({ outcome: "CONFIRMED_FRAUD", note: "Same card on all three" });
    await waitFor(() => expect(calls.filter((call) => call.url === "/api/v1/clusters/c7")).toHaveLength(2));
  });

  it("shows why a decision failed and keeps the form usable", async () => {
    mockFetch({
      ...routesFor(),
      "/api/v1/clusters/c7/decisions": (init?: RequestInit) =>
        init?.method === "POST" ? { status: 404, body: { detail: "Cluster c7 not found." } } : { body: [] },
    });
    window.location.hash = "#/clusters/c7";
    render(<App />);

    await userEvent.click(await screen.findByRole("button", { name: "Not fraud" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Cluster c7 not found.");
    expect(screen.getByRole("button", { name: "Not fraud" })).toBeEnabled();
  });

  it("describes proposed and accepted merges in the history", async () => {
    const event = (event_id: number, event_type: string, actor: string, details: Record<string, unknown>) => ({
      event_id,
      occurred_at: "2026-11-14T03:00:00Z",
      event_type,
      account_id: event_type === "merge.proposed" ? "acc_3" : null,
      cluster_id: "c7",
      actor,
      details,
    });
    mockFetch({
      ...routesFor(),
      "/api/v1/audit-events": () => ({
        body: [
          event(2, "merge.accepted", "Ana", { cluster_size: 3 }),
          event(1, "merge.proposed", "system", { other_cluster_id: "c9" }),
        ],
      }),
    });
    window.location.hash = "#/clusters/c7";
    render(<App />);

    expect(await screen.findByText("Ana merged clusters (3 accounts)")).toBeInTheDocument();
    expect(screen.getByText("acc_3 also links to cluster c9; merge proposed")).toBeInTheDocument();
  });

  it("reports a cluster that does not exist", async () => {
    mockFetch({});
    window.location.hash = "#/clusters/c999999";
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Cluster c999999 not found.");
    expect(screen.getByRole("link", { name: /Back to the review queue/ })).toHaveAttribute("href", "#/");
  });
});

describe("merge proposals in the queue", () => {
  it("lists open proposals with the evidence and a link to review each one", async () => {
    const { calls } = mockFetch({
      "/api/v1/clusters?": () => ({ body: [] }),
      "/api/v1/takeovers?": () => ({ body: [] }),
      "/api/v1/mules?": () => ({ body: [] }),
      "/api/v1/merge-proposals?": () => ({ body: [proposal()] }),
    });

    render(<App />);

    const table = await screen.findByRole("table", { name: "Merge proposals waiting for a decision" });
    const row = within(table).getAllByRole("row")[1]!;
    expect(row).toHaveTextContent("c4 ↔ c5");
    expect(row).toHaveTextContent("Same phone, similar email (90%)");
    expect(within(row).getByText("3")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Review merge of c4 and c5" })).toHaveAttribute(
      "href",
      `#/proposals/${PROPOSAL_ID}`,
    );
    expect(calls.some((call) => call.url === "/api/v1/merge-proposals?status=OPEN&limit=100")).toBe(true);
  });

  it("keeps the cluster queue usable when proposals fail to load, and refreshes both", async () => {
    let up = false;
    mockFetch({
      "/api/v1/clusters?": () => ({ body: [queueItem()] }),
      "/api/v1/takeovers?": () => ({ body: [] }),
      "/api/v1/mules?": () => ({ body: [] }),
      "/api/v1/merge-proposals?": () =>
        up ? { body: [proposal()] } : { status: 503, body: { detail: "Linking is temporarily unavailable. Retry later." } },
    });
    render(<App />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Merge proposals could not be loaded: Linking is temporarily unavailable",
    );
    expect(screen.getByRole("link", { name: "c7" })).toBeInTheDocument();
    up = true;
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByRole("link", { name: "Review merge of c4 and c5" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("proposal page", () => {
  const url = `/api/v1/merge-proposals/${PROPOSAL_ID}`;

  function routesFor(current = proposal()) {
    return {
      [`${url}/accept`]: () => ({ body: mergeAcceptResult("Ana") }),
      [`${url}/reject`]: () => ({
        body: proposal({ status: "REJECTED", decided_by: "Ana", decided_at: "2026-11-14T03:00:00Z", note: "Different people" }),
      }),
      [url]: () => ({ body: current }),
    };
  }

  function open() {
    window.location.hash = `#/proposals/${PROPOSAL_ID}`;
    render(<App />);
  }

  it("shows both sides and the evidence that joins them", async () => {
    mockFetch(routesFor());
    open();

    expect(await screen.findByRole("heading", { name: "Merge c4 and c5?" })).toBeInTheDocument();
    expect(screen.getByTestId("evidence")).toHaveTextContent(
      "acc_3 joined c4 and also links to c5: Same phone, similar email (90%)",
    );
    const sideA = screen.getByRole("list", { name: "Side A: cluster c4 accounts" });
    expect(within(sideA).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "acc_1",
      "acc_3 (new account)",
    ]);
    const sideB = screen.getByRole("list", { name: "Side B: cluster c5 accounts" });
    expect(within(sideB).getByText("acc_2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See why cluster c5 is linked" })).toHaveAttribute("href", "#/clusters/c5");
  });

  it("decides as the signed-in analyst, with no name to type", async () => {
    const { calls } = mockFetch(routesFor());
    open();
    const merge = await screen.findByRole("button", { name: "Merge clusters" });

    expect(merge).toBeEnabled();
    expect(screen.getByRole("button", { name: "Keep apart" })).toBeEnabled();
    expect(screen.queryByLabelText("Your name")).not.toBeInTheDocument();
    expect(screen.getByText("Deciding as").closest("p")).toHaveTextContent("Deciding as ana");
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("merges with the note and no name, then shows the merged cluster", async () => {
    const { calls } = mockFetch(routesFor());
    open();

    await userEvent.type(await screen.findByLabelText("Note (optional)"), "Same phone");
    await userEvent.click(screen.getByRole("button", { name: "Merge clusters" }));

    const result = await screen.findByTestId("merge-result");
    expect(result).toHaveTextContent("Clusters merged");
    expect(result).toHaveTextContent("Cluster c4 now has 3 accounts.");
    expect(within(result).getByRole("link", { name: "c4" })).toHaveAttribute("href", "#/clusters/c4");
    expect(within(result).getByText("Needs review")).toBeInTheDocument();
    expect(screen.getByText(/Merged by Ana/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Merge clusters" })).not.toBeInTheDocument();

    const post = calls.find((call) => call.method === "POST")!;
    expect(post.url).toBe(`${url}/accept`);
    expect(post.body).toEqual({ note: "Same phone" });
  });

  it("keeps the clusters apart on reject", async () => {
    const { calls } = mockFetch(routesFor());
    open();

    await userEvent.click(await screen.findByRole("button", { name: "Keep apart" }));

    expect(await screen.findByText(/Kept apart by Ana/)).toBeInTheDocument();
    expect(screen.getByText("This pair will not be proposed again.")).toBeInTheDocument();
    expect(screen.getByText("“Different people”")).toBeInTheDocument();
    const post = calls.find((call) => call.method === "POST")!;
    expect(post.url).toBe(`${url}/reject`);
    expect(post.body).toEqual({ note: null });
  });

  it("shows why a merge was refused and keeps the form usable", async () => {
    mockFetch({
      ...routesFor(),
      [`${url}/accept`]: () => ({
        status: 409,
        body: {
          detail: "Merging these clusters would link accounts verified as different people. Reject the proposal instead.",
        },
      }),
    });
    open();

    await userEvent.click(await screen.findByRole("button", { name: "Merge clusters" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("verified as different people");
    expect(screen.getByRole("button", { name: "Merge clusters" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Keep apart" })).toBeEnabled();
  });

  it("shows a decided proposal without the form", async () => {
    mockFetch(routesFor(mergeAcceptResult("Ben").proposal));
    open();

    expect(await screen.findByText(/Merged by Ben/)).toBeInTheDocument();
    expect(screen.getByText("Merged", { selector: ".badge" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Your name")).not.toBeInTheDocument();
  });

  it("says when both sides are already in one cluster", async () => {
    mockFetch(routesFor(proposal({ current_cluster_b: "c4" })));
    open();
    expect(await screen.findByText(/already in one cluster/)).toBeInTheDocument();
  });

  it("reports a proposal that does not exist", async () => {
    mockFetch({});
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Merge proposal not found.");
  });
});

describe("possible mules in the queue", () => {
  it("lists flagged accounts with their signals and a link to their cluster", async () => {
    const { calls } = mockFetch({
      "/api/v1/clusters?": () => ({ body: [] }),
      "/api/v1/takeovers?": () => ({ body: [] }),
      "/api/v1/mules?": () => ({ body: [muleSummary(), muleSummary({ account_id: "acc_9", cluster_id: "c9", cluster_size: 3, mule_score: 0.85 })] }),
      "/api/v1/merge-proposals?": () => ({ body: [] }),
    });

    render(<App />);

    const table = await screen.findByRole("table", { name: "Possible mules waiting for review" });
    const [, first, second] = within(table).getAllByRole("row");
    expect(first).toHaveTextContent("acc_1");
    expect(first).toHaveTextContent("94%");
    expect(first).toHaveTextContent("6 unrelated payers in 25 min, 90% sent on within 30 min, on a money chain of 2 accounts");
    expect(within(first!).getByRole("link", { name: "Review acc_1 in cluster c7" })).toHaveAttribute("href", "#/clusters/c7");
    expect(second).toHaveTextContent("(3 accounts)");
    expect(calls.some((call) => call.url === "/api/v1/mules?limit=100")).toBe(true);
  });

  it("says so when there are none, and keeps the cluster queue when they fail to load", async () => {
    let up = false;
    mockFetch({
      "/api/v1/clusters?": () => ({ body: [queueItem()] }),
      "/api/v1/takeovers?": () => ({ body: [] }),
      "/api/v1/mules?": () => (up ? { body: [] } : { status: 503, body: { detail: "Linking is temporarily unavailable. Retry later." } }),
      "/api/v1/merge-proposals?": () => ({ body: [] }),
    });
    render(<App />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Possible mules could not be loaded: Linking is temporarily unavailable");
    expect(screen.getByRole("link", { name: "c7" })).toBeInTheDocument();
    up = true;
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText("No possible mules waiting.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows when a flag has no recorded time yet", async () => {
    mockFetch({
      "/api/v1/clusters?": () => ({ body: [] }),
      "/api/v1/takeovers?": () => ({ body: [] }),
      "/api/v1/mules?": () => ({ body: [muleSummary({ flagged_at: null })] }),
      "/api/v1/merge-proposals?": () => ({ body: [] }),
    });
    render(<App />);
    expect(await screen.findByText("Just now")).toBeInTheDocument();
  });
});

describe("money movement on the cluster page", () => {
  function routesWith(cluster = clusterDetail()) {
    return {
      "/api/v1/clusters/c7/decisions": () => ({ body: [] }),
      "/api/v1/clusters/c7": () => ({ body: cluster }),
      "/api/v1/audit-events": () => ({ body: [] }),
      "/api/v1/accounts/acc_1/transfers": () => ({
        body: [
          transferItem({ transfer_id: "t2", direction: "OUT", from_account: "acc_1", to_account: "acc_2", amount_cents: 165_810 }),
          transferItem(),
        ],
      }),
    };
  }

  it("shows each member's mule score and signals, likeliest first", async () => {
    mockFetch(routesWith(clusterDetail({
      mule_scores: [
        muleScore({ account_id: "acc_2", mule_score: 0.6, mule_flagged: false, mule_reasons: [{ code: "fan_in", description: "20 unrelated payers in 6 h" }] }),
        muleScore(),
      ],
    })));
    window.location.hash = "#/clusters/c7";
    render(<App />);

    const heading = await screen.findByRole("heading", { name: "Money movement" });
    const items = within(heading.parentElement!).getAllByRole("listitem", { name: /^Money movement of/ });
    expect(items.map((item) => item.getAttribute("aria-label"))).toEqual([
      "Money movement of acc_1",
      "Money movement of acc_2",
    ]);
    expect(within(items[0]!).getByText("Likely mule")).toBeInTheDocument();
    expect(within(items[0]!).getByText("Mule score 94%")).toBeInTheDocument();
    expect(within(items[0]!).getByText("90% sent on within 30 min")).toBeInTheDocument();
    expect(within(items[1]!).getByText("Not flagged")).toBeInTheDocument();
    expect(within(items[1]!).getByText("20 unrelated payers in 6 h")).toBeInTheDocument();
  });

  it("loads recent transfers only when asked, with direction, other account and amount", async () => {
    const { calls } = mockFetch(routesWith(clusterDetail({ mule_scores: [muleScore()] })));
    window.location.hash = "#/clusters/c7";
    render(<App />);

    await userEvent.click(await screen.findByRole("button", { name: "Show recent transfers" }));

    const table = await screen.findByRole("table", { name: "Recent transfers of acc_1" });
    const [, out, into] = within(table).getAllByRole("row");
    expect(out).toHaveTextContent("Out");
    expect(out).toHaveTextContent("acc_2");
    expect(out).toHaveTextContent("$1,658.10");
    expect(into).toHaveTextContent("In");
    expect(into).toHaveTextContent("ext_victim_1");
    expect(into).toHaveTextContent("$1,842.33");
    expect(calls.filter((call) => call.url.startsWith("/api/v1/accounts/acc_1/transfers"))).toHaveLength(1);
    expect(calls.find((call) => call.url.startsWith("/api/v1/accounts/"))!.url).toBe("/api/v1/accounts/acc_1/transfers?limit=20");
  });

  it("says why transfers could not be loaded", async () => {
    mockFetch({
      ...routesWith(clusterDetail({ mule_scores: [muleScore({ mule_reasons: [] , mule_flagged: false, mule_score: 0 })] })),
      "/api/v1/accounts/acc_1/transfers": () => ({ status: 404, body: { detail: "Account acc_1 not found." } }),
    });
    window.location.hash = "#/clusters/c7";
    render(<App />);

    expect(await screen.findByText("No mule signals.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show recent transfers" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Transfers could not be loaded: Account acc_1 not found.");
  });

  it("is left out when no member has moved money", async () => {
    mockFetch(routesWith());
    window.location.hash = "#/clusters/c7";
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Cluster c7" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Money movement" })).not.toBeInTheDocument();
  });

  it("describes a mule flag in the history", async () => {
    mockFetch({
      ...routesWith(),
      "/api/v1/audit-events": () => ({
        body: [{
          event_id: 5, occurred_at: "2026-11-14T03:00:00Z", event_type: "mule.flagged", account_id: "acc_1",
          cluster_id: "c7", actor: "system", details: { description: "6 unrelated payers in 25 min" },
        }],
      }),
    });
    window.location.hash = "#/clusters/c7";
    render(<App />);
    expect(await screen.findByText("acc_1 flagged as a likely mule: 6 unrelated payers in 25 min")).toBeInTheDocument();
  });
});

describe("money", () => {
  it("formats cents as Australian dollars", () => {
    expect(money(184_233)).toBe("$1,842.33");
    expect(money(5)).toBe("$0.05");
  });
});

describe("api client", () => {
  it("explains a network failure in plain words", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }));
    await expect(api.reviewQueue()).rejects.toEqual(new ApiError(0, "Can't reach the linking service. Check that it is running."));
  });

  it("falls back to a status message when the error body is not JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("oops", { status: 500 })));
    await expect(api.cluster("c1")).rejects.toHaveProperty("message", "The service answered with status 500.");
  });

  it("sends an empty note as null", async () => {
    const { calls } = mockFetch({ "/api/v1/clusters/c1/decisions": () => ({ status: 201, body: decisionResult("x") }) });
    await api.decide("c1", "NOT_FRAUD", "   ");
    expect(calls[0]!.body).toEqual({ outcome: "NOT_FRAUD", note: null });
  });
});

describe("labels", () => {
  it("has a plain name for known codes and a readable fallback for new ones", () => {
    expect(ruleLabel("device_and_email")).toBe("Same phone, similar email");
    expect(ruleLabel("brand_new_rule")).toBe("brand new rule");
    expect(signalLabel("same_device")).toBe("same phone");
  });
});
