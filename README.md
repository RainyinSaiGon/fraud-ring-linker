# fraud-ring-linker

Links accounts that are probably controlled by the same person: the pattern
behind mule networks, synthetic identities and sign-up bonus abuse.

Given account sign-ups (email, device, IP, payment fingerprint, time) and a list
of account pairs known to be different people (for example, both passed
identity verification), it groups accounts into clusters. It works in two modes:

- **Batch:** link a whole dataset at once.
- **Stream:** assign each new account to a cluster as it arrives, in well under
  a millisecond per event, without re-running the batch.

## How it decides

- **Rarity matters.** A device or payment card shared by 2 accounts is strong
  evidence. One shared by 500 accounts (a café's IP, a popular phone model) is
  not, so every signal's weight shrinks as more accounts share it.
- **No single weak signal links accounts.** Same IP, same device or close
  sign-up times alone never link two accounts. A named rule must fire, such as
  "rare payment card" or "same device and similar email".
- **Verified-distinct pairs are absolute.** Two accounts known to be different
  people never end up in one cluster, even through a chain of other accounts.
  The strongest links are kept first, so the weakest link in a chain is the one
  that is cut.
- **Streaming never rewrites history.** A new account joins at most one existing
  cluster, so earlier answers are never contradicted.

The reasoning, trade-offs and operating point are in
[go/DECISIONS.md](go/DECISIONS.md).

## Layout

| Folder | What it is |
|---|---|
| [`java/engine/`](java/engine/) | Java 21 engine and CLI (Gradle). This is where new work happens. |
| [`java/service/`](java/service/) | Spring Boot REST service: live linking, cluster explanations, analyst decisions, audit log. |
| [`web/`](web/) | React analyst dashboard for cluster evidence, takeover and mule alerts, and merge proposals. |
| [`tools/simulator/`](tools/simulator/) | Synthetic sign-ups, transfers and login histories for testing the service. |
| [`go/`](go/) | The original Go implementation, kept as the reference. |
| [`tools/parity/`](tools/parity/) | Synthetic data generator (Node) and a script that checks Go and Java give byte-identical output. |

## Try the analyst dashboard

With JDK 21 and Node 22 or newer, run these commands from the repository root.

```bash
(cd java && ./gradlew :service:bootJar)
cd web
npm ci
npm run demo
```

Open <http://127.0.0.1:5173> and choose **Open demo queue**. Search for
`demo_` to see matching clusters, sort by confidence, or choose **Takeovers**
to inspect suspicious sign-ins. The demo starts a private in-memory H2 service,
seeds synthetic events and offers an analyst session to anyone who can reach
the demo server. Keep it local. Stop it with Ctrl+C to discard the demo data.

For the regular OpenID Connect setup, see [web/README.md](web/README.md).

## Quick start (Java)

```bash
cd java
./gradlew build
# Command line
java -jar engine/build/libs/fraud-ring-linker.jar link \
  --accounts accounts.jsonl --constraints constraints.jsonl --output clusters.json
# REST service, no database setup needed; local tokens come from tools/dev-auth
./gradlew :service:bootJar
java -jar service/build/libs/fraud-ring-linker-service.jar --spring.profiles.active=h2 \
  $(node ../tools/dev-auth/dev-auth.mjs keys /tmp/linker-keys)
```

See [java/README.md](java/README.md) for the API, risk actions and design
decisions, and [java/engine/README.md](java/engine/README.md) for input formats.

## What happens to a linked account

The service turns clusters into an action: `ALLOW`, `REVIEW` or `RESTRICT`.
It never restricts on the engine's say-so alone: an analyst confirms a ring
first. From then on, any new account that links to that ring is restricted
the moment it signs up.

## Testing

- **Unit, web and integration tests:** `./gradlew build` in `java/`, `go test -race ./...` in `go/`.
  Service tests run the same API scenarios on H2 and on real PostgreSQL (Testcontainers).
- **Parity:** `tools/parity/parity.sh` generates messy synthetic datasets and
  checks both implementations agree byte for byte, in batch and stream mode.
- **CI:** GitHub Actions runs all three on every push and pull request.

All data in this repository is synthetic. Never commit real customer data.
