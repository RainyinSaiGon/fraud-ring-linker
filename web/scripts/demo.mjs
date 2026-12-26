// Local synthetic demo only. Each run has its own in-memory service and signing key.
// No real identity provider, credentials or external database are needed.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { createServer } from "vite";
import { ensureKeys, mintToken, serviceArgs } from "../../tools/dev-auth/dev-auth.mjs";

const { values } = parseArgs({ options: {
  host: { type: "string", default: "127.0.0.1" },
  port: { type: "string", default: "5173" },
} });
const jar = "../java/service/build/libs/fraud-ring-linker-service.jar";
if (!existsSync(jar)) throw new Error("Build the service first: cd ../java && ./gradlew :service:bootJar");

const dir = mkdtempSync(join(tmpdir(), "linker-demo-"));
const keys = ensureKeys(dir);
const key = readFileSync(keys.privateKey, "utf8");
const service = spawn("java", ["-jar", jar, "--spring.profiles.active=h2",
  "--server.address=127.0.0.1", "--server.port=0",
  "--spring.datasource.url=jdbc:h2:mem:demo;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
  ...serviceArgs(keys.publicKey)], { stdio: ["ignore", "pipe", "inherit"] });

let simulator;
process.on("exit", () => {
  simulator?.kill();
  service.kill();
  rmSync(dir, { force: true, recursive: true });
});
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => process.exit(0));
service.on("exit", () => {
  console.error("The demo service stopped.");
  process.exit(1);
});

// Let the OS assign a free port. Never send demo traffic to an existing service.
const target = await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error("Timed out starting the demo service")), 90000);
  createInterface({ input: service.stdout }).on("line", (line) => {
    console.log(line);
    const port = line.match(/Tomcat started on port (\d+)/)?.[1];
    if (port) {
      clearTimeout(timeout);
      resolve(`http://127.0.0.1:${port}`);
    }
  });
});

await new Promise((resolve, reject) => {
  const token = mintToken(key, { sub: "simulator", roles: ["ingest"], minutes: 5 });
  simulator = spawn(process.execPath, ["../tools/simulator/src/cli.mjs", "run", "--base-url", target,
    "--logins", "--rings", "14", "--run-id", "demo", "--truth", join(dir, "truth.json")],
    { stdio: "inherit", env: { ...process.env, LINKER_TOKEN: token } });
  simulator.on("error", reject);
  simulator.on("exit", (code) => code === 0 ? resolve() : reject(new Error("Could not seed demo data")));
});

process.env.API_TARGET = target;
const vite = await createServer({
  server: { host: values.host, port: Number(values.port), strictPort: true, cors: false },
  define: { "import.meta.env.VITE_SYNTHETIC_DEMO": "true" },
  plugins: [{
    name: "synthetic-demo-session",
    configureServer(server) {
      return () => server.middlewares.use("/demo/session", (req, res) => {
        if (req.method !== "POST" || req.headers["x-demo"] !== "1") {
          res.writeHead(403).end();
          return;
        }
        res.setHeader("Cache-Control", "no-store");
        res.end(mintToken(key, { sub: "demo", roles: ["analyst"], minutes: 30 }));
      });
    },
  }],
});
await vite.listen();
vite.printUrls();
