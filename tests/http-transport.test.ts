import { afterEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { startHttpServer } from "../mcp-server.ts";

const API_TOKEN = "test-librenms-api-token";
const HTTP_TOKEN = "0123456789abcdef0123456789abcdef";

let closeServer: (() => Promise<void>) | undefined;
afterEach(async () => {
  vi.unstubAllEnvs();
  await closeServer?.();
  closeServer = undefined;
});

function testEnv(overrides: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    LIBRENMS_URL: "http://localhost:9", // content-guard: allow infrastructure/localhost-port
    LIBRENMS_TOKEN: API_TOKEN,
    LIBRENMS_MCP_HTTP_TOKEN: HTTP_TOKEN,
    LIBRENMS_MCP_HTTP_PORT: "0",
    ...overrides,
  };
}

describe("Streamable HTTP transport", () => {
  it("defaults to loopback and requires the configured bearer token", async () => {
    const handle = await startHttpServer(testEnv());
    closeServer = () => handle.close();
    expect(new URL(handle.url).hostname).toBe("127.0.0.1"); // content-guard: allow infrastructure/loopback-ipv4

    const denied = await fetch(handle.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(denied.status).toBe(401);
  });

  it.each([
    ["identical", HTTP_TOKEN],
    ["whitespace-padded", `  ${HTTP_TOKEN}\t`],
  ])("refuses an HTTP bearer equal to the %s LibreNMS API token", async (_label, apiToken) => {
    await expect(startHttpServer(testEnv({ LIBRENMS_TOKEN: apiToken }))).rejects.toThrow();
  });

  it("completes a basic MCP round trip over HTTP", async () => {
    const handle = await startHttpServer(testEnv());
    closeServer = () => handle.close();
    const transport = new StreamableHTTPClientTransport(new URL(handle.url), {
      requestInit: { headers: { Authorization: `Bearer ${HTTP_TOKEN}` } },
    });
    const client = new Client({ name: "http-transport-test", version: "0.0.0" });
    try {
      await client.connect(transport);
      const result = await client.listTools();
      expect(result.tools).toHaveLength(17);
      expect(result.tools.find((tool) => tool.name === "librenms_status")?.annotations?.readOnlyHint).toBe(true);
    } finally {
      await client.close();
      await transport.close();
    }
  });
});
