// A minimal MCP (Model Context Protocol) client for the Streamable HTTP
// transport, built from scratch instead of the official
// @modelcontextprotocol/sdk package — that package pulls in Node/server-only
// dependencies (express, hono, cross-spawn, which spawns child processes)
// that can't run on React Native. This implements only what's needed here:
// the initialize handshake, tools/list, and tools/call, all over `fetch`.
//
// Spec reference: https://modelcontextprotocol.io/specification (Streamable
// HTTP transport, 2025-06-18 protocol version).

export type McpServerConfig = {
  url: string;
  headers?: Record<string, string>;
};

export type McpTool = {
  name: string;
  description?: string;
  inputSchema?: unknown;
};

export type McpSession = {
  config: McpServerConfig;
  sessionId: string | null;
  protocolVersion: string;
};

type JsonRpcResponse = {
  jsonrpc: '2.0';
  id?: number | string;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
};

const PROTOCOL_VERSION = '2025-06-18';

let nextRequestId = 1;

function sessionHeaders(session: McpSession): Record<string, string> {
  const headers: Record<string, string> = {
    'MCP-Protocol-Version': session.protocolVersion,
  };
  if (session.sessionId) {
    headers['Mcp-Session-Id'] = session.sessionId;
  }
  return headers;
}

// Streamable HTTP responses sent as SSE frame each JSON-RPC message as a
// "data: <json>" line. Progress notifications may appear before the actual
// response, so this scans from the end for the first message carrying the
// request's id.
function parseSseJsonRpc(text: string): JsonRpcResponse | null {
  const dataLines = text
    .split('\n')
    .filter(line => line.startsWith('data:'))
    .map(line => line.slice(5).trim())
    .filter(Boolean);

  for (let i = dataLines.length - 1; i >= 0; i--) {
    try {
      const parsed = JSON.parse(dataLines[i]!) as JsonRpcResponse;
      if (parsed.id !== undefined) {
        return parsed;
      }
    } catch {
      // Not a JSON-RPC payload (e.g. a comment line) — skip it.
    }
  }
  return null;
}

async function sendJsonRpc(
  config: McpServerConfig,
  method: string,
  params: Record<string, unknown>,
  extraHeaders: Record<string, string>,
  isNotification = false,
): Promise<{ result: JsonRpcResponse | null; sessionId: string | null }> {
  const body: Record<string, unknown> = { jsonrpc: '2.0', method, params };
  if (!isNotification) {
    body.id = nextRequestId++;
  }

  const response = await fetch(config.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...config.headers,
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });

  const sessionId = response.headers.get('mcp-session-id');

  if (!response.ok) {
    throw new Error(`MCP request failed (${method}): HTTP ${response.status}`);
  }

  if (isNotification) {
    return { result: null, sessionId };
  }

  const contentType = response.headers.get('content-type') ?? '';
  const text = await response.text();
  const parsed = contentType.includes('text/event-stream')
    ? parseSseJsonRpc(text)
    : text
      ? (JSON.parse(text) as JsonRpcResponse)
      : null;

  if (parsed?.error) {
    throw new Error(`MCP error (${method}): ${parsed.error.message}`);
  }

  return { result: parsed, sessionId };
}

export async function connectMcpServer(
  config: McpServerConfig,
): Promise<McpSession> {
  const init = await sendJsonRpc(
    config,
    'initialize',
    {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'Vemorise', version: '1.0.0' },
    },
    {},
  );

  const initResult = init.result?.result as
    | { protocolVersion?: string }
    | undefined;
  if (!initResult) {
    throw new Error('MCP server returned no result for initialize.');
  }

  const session: McpSession = {
    config,
    sessionId: init.sessionId,
    protocolVersion: initResult.protocolVersion ?? PROTOCOL_VERSION,
  };

  // Completes the handshake per spec — servers may reject subsequent
  // requests without it. It's a notification: no response is expected.
  await sendJsonRpc(
    config,
    'notifications/initialized',
    {},
    sessionHeaders(session),
    true,
  );

  return session;
}

export async function listMcpTools(session: McpSession): Promise<McpTool[]> {
  const { result } = await sendJsonRpc(
    session.config,
    'tools/list',
    {},
    sessionHeaders(session),
  );
  const tools = (result?.result as { tools?: McpTool[] } | undefined)?.tools;
  return tools ?? [];
}

export async function callMcpTool(
  session: McpSession,
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  const { result } = await sendJsonRpc(
    session.config,
    'tools/call',
    { name, arguments: args },
    sessionHeaders(session),
  );
  return result?.result;
}
