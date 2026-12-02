import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { resolveConfig, type LibreNmsConfig } from "./src/config.ts";
import { boundaryErrorMessage } from "./src/error-message.ts";
import { LibreNmsClient } from "./src/librenms-client.ts";
import { registerSecret, redact } from "./src/security.ts";
import { validateToolArgs } from "./src/validate.ts";
import * as toolFactories from "./src/tools/index.ts";
import { toolFail } from "./src/tools/_util.ts";
import { createStreamableHttpServer, runStreamableHttpServer, type StreamableHttpOptions, type StreamableHttpHandle } from "@lidless-labs/effect-operator-kit/streamable-http";

export function createServer(env: NodeJS.ProcessEnv = process.env): Server {
  const cfg: LibreNmsConfig = resolveConfig(env);
  registerSecret(cfg.token);

  const getClient = () => new LibreNmsClient(cfg);

  const tools = toolFactories.buildAllTools(getClient);

  const toolMap = new Map(tools.map((t) => [t.name, t]));

  const server = new Server({ name: "librenms-mcp", version: "0.3.0" }, { capabilities: { tools: {} } });

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.parameters, annotations: t.annotations })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const t = toolMap.get(req.params.name);
    if (!t) {
      return toolFail(`unknown tool: ${req.params.name}`);
    }
    try {
      const args = (req.params.arguments ?? {}) as Record<string, unknown>;
      validateToolArgs(t.parameters, t.name, args);
      return await t.execute(req.params.name, args);
    } catch (e) {
      return mcpErrorResult(e);
    }
  });

  return server;
}

export function mcpErrorResult(error: unknown) {
  const msg = redact(boundaryErrorMessage(error)) as string;
  return toolFail(msg);
}

export async function serve(): Promise<void> {
  const mode = process.env.LIBRENMS_MCP_TRANSPORT ?? "stdio";
  if (mode === "http") {
    await runStreamableHttpServer(httpOptions(process.env));
    return;
  }
  if (mode !== "stdio") {
    throw new Error("LIBRENMS_MCP_TRANSPORT must be stdio or http");
  }
  const server = createServer();
  const transport = new StdioServerTransport();
  // Strip the draft-07 `$schema` the MCP SDK stamps on tool schemas; Anthropic
  // rejects it ("must match JSON Schema draft 2020-12") when the full tool set
  // is sent, e.g. on subagent spawns. Intercept tools/list output here.
  const __send = transport.send.bind(transport);
  (transport as any).send = (message: any) => {
    const tools = message?.result?.tools;
    if (Array.isArray(tools)) {
      for (const t of tools) {
        if (t?.inputSchema) delete t.inputSchema.$schema;
        if (t?.outputSchema) delete t.outputSchema.$schema;
      }
    }
    return __send(message);
  };
  await server.connect(transport);
}

function httpOptions(env: NodeJS.ProcessEnv): StreamableHttpOptions {
  const cfg = resolveConfig(env);
  return {
    name: "librenms-mcp",
    envPrefix: "LIBRENMS_MCP_HTTP",
    env,
    defaultPort: 3000,
    // Compare the value fetch sends: Headers.set strips surrounding whitespace.
    distinctFrom: [cfg.token.trim()],
    createServer: () => createServer(env),
  };
}

/** Start HTTP without installing process signal handlers, for integration tests and embedding. */
export async function startHttpServer(env: NodeJS.ProcessEnv = process.env): Promise<StreamableHttpHandle> {
  return createStreamableHttpServer(httpOptions(env));
}
