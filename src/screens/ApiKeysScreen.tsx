import { useCallback, useState } from 'react';
import {
  Alert,
  Button,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  API_PROVIDERS,
  deleteApiKey,
  hasApiKey,
  saveApiKey,
  type ApiProvider,
} from '../services/keyVault';

const PROVIDER_LABELS: Record<ApiProvider, string> = {
  openai: 'OpenAI',
  gemini: 'Gemini',
  claude: 'Claude',
  elevenlabs: 'ElevenLabs',
};

export default function ApiKeysScreen() {
  const [configured, setConfigured] = useState<Record<string, boolean>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const refresh = useCallback(async () => {
    const entries = await Promise.all(
      API_PROVIDERS.map(async provider => [provider, await hasApiKey(provider)] as const),
    );
    setConfigured(Object.fromEntries(entries));
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const onSave = async (provider: ApiProvider) => {
    const key = drafts[provider]?.trim();
    if (!key) {
      return;
    }
    await saveApiKey(provider, key);
    setDrafts(prev => ({ ...prev, [provider]: '' }));
    await refresh();
  };

  const onClear = async (provider: ApiProvider) => {
    await deleteApiKey(provider);
    await refresh();
  };

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.intro}>
        Keys are stored only on this device, encrypted via the Android
        Keystore. They are never sent anywhere except directly to each
        provider's own API.
      </Text>
      {API_PROVIDERS.map(provider => (
        <View key={provider} style={styles.row}>
          <View style={styles.rowHeader}>
            <Text style={styles.label}>{PROVIDER_LABELS[provider]}</Text>
            <Text style={styles.status}>
              {configured[provider] ? 'Configured ✓' : 'Not set'}
            </Text>
          </View>
          <TextInput
            style={styles.input}
            placeholder={
              configured[provider] ? 'Enter a new key to replace it' : 'Paste API key'
            }
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            value={drafts[provider] ?? ''}
            onChangeText={text =>
              setDrafts(prev => ({ ...prev, [provider]: text }))
            }
          />
          <View style={styles.actions}>
            <Button title="Save" onPress={() => onSave(provider)} />
            <Button
              title="Clear"
              color="#c0392b"
              onPress={() =>
                Alert.alert(
                  `Clear ${PROVIDER_LABELS[provider]} key?`,
                  'This removes the stored key from this device.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Clear',
                      style: 'destructive',
                      onPress: () => onClear(provider),
                    },
                  ],
                )
              }
            />
          </View>
        </View>
      ))}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  intro: {
    fontSize: 13,
    color: '#888',
    marginBottom: 16,
  },
  row: {
    marginBottom: 20,
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
  },
  status: {
    fontSize: 12,
    color: '#888',
  },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(127,127,127,0.3)',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    marginBottom: 8,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
});
