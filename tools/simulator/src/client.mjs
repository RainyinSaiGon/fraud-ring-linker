// Thin HTTP client for the fraud-ring-linker REST API.

export class ApiError extends Error {
  constructor(status, problem) {
    super(problem?.detail ?? `HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.problem = problem;
  }
}

/**
 * @param {string} baseUrl   e.g. http://localhost:8080
 * @param {typeof fetch} fetchImpl  injectable for tests
 * @param {string} [token]  bearer token sent with every API call; the service refuses calls without one
 */
export function createClient(baseUrl, fetchImpl = fetch, token = undefined) {
  const root = baseUrl.replace(/\/+$/, "");

  async function request(method, path, body) {
    const response = await fetchImpl(`${root}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    const json = text ? safeJson(text) : null;
    if (!response.ok) {
      throw new ApiError(response.status, json);
    }
    return json;
  }

  return {
    registerAccount: (account) => request("POST", "/api/v1/accounts", account),
    recordLogins: (logins) => request("POST", "/api/v1/logins", { logins }),
    recordTransfers: (transfers) => request("POST", "/api/v1/transfers", { transfers }),
    reviewQueue: (limit = 500) => request("GET", `/api/v1/clusters?limit=${limit}`),
    cluster: (clusterId) => request("GET", `/api/v1/clusters/${encodeURIComponent(clusterId)}`),
    // The service records the token's analyst as who decided.
    decide: (clusterId, outcome, note) =>
      request("POST", `/api/v1/clusters/${encodeURIComponent(clusterId)}/decisions`, { outcome, note }),
    health: () => request("GET", "/actuator/health"),
  };
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return { detail: text.slice(0, 200) };
  }
}

/** The service accepts up to 500 events per request for both endpoints. */
const EVENT_BATCH = 500;
export const TRANSFER_BATCH = EVENT_BATCH;

export function sendTransfers(client, transfers, options) {
  return sendBatches(client.recordTransfers, transfers, options);
}

export function sendLogins(client, logins, options) {
  return sendBatches(client.recordLogins, logins, options);
}

/** Keep events in time order. Report each newly flagged account only once. */
async function sendBatches(record, events, { onProgress } = {}) {
  const flagged = new Set();
  let sent = 0;
  while (sent < events.length) {
    const batch = events.slice(sent, sent + EVENT_BATCH);
    const response = await record(batch);
    for (const id of response.flagged_now) flagged.add(id);
    sent += batch.length;
    onProgress?.(sent, events.length);
  }
  return { sent, flagged: [...flagged] };
}

/**
 * Registers accounts with a bounded number of requests in flight.
 * Returns one result per account, in input order: { account, response } or { account, error }.
 */
export async function registerAll(client, accounts, { concurrency = 8, onProgress } = {}) {
  const results = new Array(accounts.length);
  let nextIndex = 0;
  let done = 0;
  async function worker() {
    while (nextIndex < accounts.length) {
      const index = nextIndex++;
      const account = accounts[index];
      try {
        results[index] = { account, response: await client.registerAccount(account) };
      } catch (error) {
        results[index] = { account, error };
      }
      done += 1;
      onProgress?.(done, accounts.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, accounts.length) }, worker));
  return results;
}
