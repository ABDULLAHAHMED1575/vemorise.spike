import * as Keychain from 'react-native-keychain';

// An MCP server's optional auth token, kept out of SQLite the same way the
// BYOK vault keeps provider API keys out of it — one Keychain entry per
// server, keyed by the server's own id (not a fixed provider enum, since
// the user can add any number of servers).
function serviceFor(serverId: string): string {
  return `vemorise.mcp.${serverId}`;
}

export async function saveMcpToken(
  serverId: string,
  token: string,
): Promise<void> {
  await Keychain.setGenericPassword('mcp-token', token, {
    service: serviceFor(serverId),
  });
}

export async function getMcpToken(serverId: string): Promise<string | null> {
  const result = await Keychain.getGenericPassword({
    service: serviceFor(serverId),
  });
  return result ? result.password : null;
}

export async function deleteMcpToken(serverId: string): Promise<void> {
  await Keychain.resetGenericPassword({ service: serviceFor(serverId) });
}
