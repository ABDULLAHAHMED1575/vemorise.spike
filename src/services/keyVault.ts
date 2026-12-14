import * as Keychain from 'react-native-keychain';

// BYOK vault: each provider's API key is stored as its own Keychain entry,
// which on Android is backed by EncryptedSharedPreferences + the Android
// Keystore. Keys never touch SQLite (schema.ts), which is unencrypted.
export type ApiProvider = 'openai' | 'gemini' | 'claude' | 'elevenlabs';

export const API_PROVIDERS: ApiProvider[] = [
  'openai',
  'gemini',
  'claude',
  'elevenlabs',
];

function serviceFor(provider: ApiProvider): string {
  return `vemorise.key.${provider}`;
}

export async function saveApiKey(
  provider: ApiProvider,
  key: string,
): Promise<void> {
  const service = serviceFor(provider);
  // genericPassword requires a username field too; the provider name
  // doubles as it since only one key is stored per service.
  await Keychain.setGenericPassword(provider, key, { service });
}

export async function getApiKey(
  provider: ApiProvider,
): Promise<string | null> {
  const service = serviceFor(provider);
  const result = await Keychain.getGenericPassword({ service });
  return result ? result.password : null;
}

export async function deleteApiKey(provider: ApiProvider): Promise<void> {
  const service = serviceFor(provider);
  await Keychain.resetGenericPassword({ service });
}

export async function hasApiKey(provider: ApiProvider): Promise<boolean> {
  return (await getApiKey(provider)) !== null;
}
