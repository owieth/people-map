import { fork, spawnSync, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const SCRIPT = join(import.meta.dirname, "check-port.mjs");
const LISTENER = `
  const server = require("node:net").createServer();
  server.listen(0, process.argv[1], () => process.send(server.address().port));
`;

const hasIpv6 = Object.values(networkInterfaces()).some((addresses) =>
  addresses?.some(({ address }) => address === "::1"),
);

let listener: ChildProcess | undefined;

async function listenOn(host: string): Promise<number> {
  listener = fork("-e", [LISTENER, host], { execArgv: [] });
  const [port] = await once(listener, "message");
  return port as number;
}

async function stopListening() {
  if (!listener) return;
  const exited = once(listener, "exit");
  listener.kill();
  await exited;
  listener = undefined;
}

function checkPort(port: number) {
  return spawnSync(process.execPath, [SCRIPT, String(port)], {
    encoding: "utf8",
  });
}

afterEach(stopListening);

describe("check-port", () => {
  it.each(["127.0.0.1", "0.0.0.0", ...(hasIpv6 ? ["::1"] : [])])(
    "fails with an explanation when the port is taken on %s",
    async (host) => {
      const port = await listenOn(host);
      const result = checkPort(port);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(`Port ${port} is already in use`);
    },
  );

  it("passes once the port is free", async () => {
    const port = await listenOn("127.0.0.1");
    await stopListening();
    expect(checkPort(port).status).toBe(0);
  });
});
