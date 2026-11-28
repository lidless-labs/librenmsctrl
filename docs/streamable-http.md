# Streamable HTTP

The MCP adapter uses stdio by default. To run it over the shared Streamable HTTP transport, set `LIBRENMS_MCP_TRANSPORT=http` before starting `librenmsctrl mcp` or `librenms-mcp`.

```sh
export LIBRENMS_URL=https://librenms.example.com
export LIBRENMS_TOKEN=<your-api-token>
export LIBRENMS_MCP_TRANSPORT=http
export LIBRENMS_MCP_HTTP_TOKEN=<at-least-32-character-random-bearer-token>
librenmsctrl mcp
```

The HTTP server listens on `127.0.0.1:3000` by default. <!-- content-guard: allow infrastructure/loopback-ipv4 --> MCP requests use `/mcp`; `/healthz` is available for a basic health check. The server enforces the bearer token when configured, compares it in constant time, never logs it, and rejects a token that matches `LIBRENMS_TOKEN`. Set a generated token with at least 32 characters. The shared helper caps request bodies at 1 MiB, limits sessions, checks Host and Origin, and provides graceful shutdown.

| Variable | Default | Purpose |
|---|---|---|
| `LIBRENMS_MCP_TRANSPORT` | `stdio` | Select `stdio` or `http`. |
| `LIBRENMS_MCP_HTTP_HOST` | `127.0.0.1` <!-- content-guard: allow infrastructure/loopback-ipv4 --> | Bind address. Wildcards are refused. |
| `LIBRENMS_MCP_HTTP_PORT` | `3000` | Listen port. Use `0` to request an ephemeral port when embedding. |
| `LIBRENMS_MCP_HTTP_TOKEN` | unset | Bearer credential. Required for any non-loopback bind and required on requests whenever configured. |
| `LIBRENMS_MCP_HTTP_ALLOWED_HOSTS` | unset | Comma-separated Host values for a reverse proxy. |
| `LIBRENMS_MCP_HTTP_ALLOWED_ORIGINS` | unset | Comma-separated exact Origin values. |

To expose the listener beyond the machine, explicitly set `LIBRENMS_MCP_HTTP_HOST` to a specific non-loopback address and configure `LIBRENMS_MCP_HTTP_TOKEN`. Do not use the LibreNMS API token as the HTTP bearer credential. The helper refuses wildcard addresses. Use a trusted private network or a TLS reverse proxy for remote access; the built-in listener serves plain HTTP and does not emit CORS headers.

Example remote MCP configuration (replace placeholder values):

```json
{
  "url": "https://mcp.example.com/mcp",
  "headers": {
    "Authorization": "Bearer <at-least-32-character-random-bearer-token>"
  }
}
```
