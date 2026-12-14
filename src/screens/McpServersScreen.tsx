import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Button,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  createMcpServer,
  deleteMcpServer,
  listMcpServers,
  type McpServer,
} from '../db/schema';
import { deleteMcpToken, getMcpToken, saveMcpToken } from '../services/mcpAuth';
import { connectMcpServer, listMcpTools } from '../services/mcpClient';

type ServerStatus = {
  testing: boolean;
  result: string | null;
};

function generateId(): string {
  return `mcp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function McpServersScreen() {
  const [servers, setServers] = useState<McpServer[]>([]);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [adding, setAdding] = useState(false);
  const [statuses, setStatuses] = useState<Record<string, ServerStatus>>({});

  const refresh = useCallback(async () => {
    const list = await listMcpServers();
    setServers(list);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const onAdd = async () => {
    const trimmedName = name.trim();
    const trimmedUrl = url.trim();
    if (!trimmedName || !trimmedUrl) {
      Alert.alert('Name and URL are both required.');
      return;
    }
    setAdding(true);
    try {
      const server = await createMcpServer(generateId(), trimmedName, trimmedUrl);
      if (token.trim()) {
        await saveMcpToken(server.id, token.trim());
      }
      setName('');
      setUrl('');
      setToken('');
      await refresh();
    } finally {
      setAdding(false);
    }
  };

  const onDelete = (server: McpServer) => {
    Alert.alert(`Remove ${server.name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await deleteMcpServer(server.id);
          await deleteMcpToken(server.id);
          await refresh();
        },
      },
    ]);
  };

  const onTest = async (server: McpServer) => {
    setStatuses(prev => ({ ...prev, [server.id]: { testing: true, result: null } }));
    try {
      const authToken = await getMcpToken(server.id);
      const session = await connectMcpServer({
        url: server.url,
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      const tools = await listMcpTools(session);
      setStatuses(prev => ({
        ...prev,
        [server.id]: {
          testing: false,
          result: `Connected ✓ — ${tools.length} tool${tools.length === 1 ? '' : 's'} available`,
        },
      }));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setStatuses(prev => ({
        ...prev,
        [server.id]: { testing: false, result: `Failed: ${message}` },
      }));
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.sectionLabel}>Add a server</Text>
        <TextInput
          style={styles.input}
          placeholder="Name (e.g. My Research Server)"
          value={name}
          onChangeText={setName}
        />
        <TextInput
          style={styles.input}
          placeholder="https://example.com/mcp"
          autoCapitalize="none"
          autoCorrect={false}
          value={url}
          onChangeText={setUrl}
        />
        <TextInput
          style={styles.input}
          placeholder="Auth token (optional)"
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          value={token}
          onChangeText={setToken}
        />
        <Button title={adding ? 'Adding...' : 'Add Server'} onPress={onAdd} disabled={adding} />

        <Text style={styles.sectionLabel}>Servers</Text>
        {servers.length === 0 && (
          <Text style={styles.empty}>No MCP servers added yet.</Text>
        )}
        {servers.map(server => {
          const status = statuses[server.id];
          return (
            <View key={server.id} style={styles.card}>
              <Text style={styles.name}>{server.name}</Text>
              <Text style={styles.url}>{server.url}</Text>
              {status?.testing && <ActivityIndicator style={styles.spinner} />}
              {status?.result && (
                <Text
                  style={[
                    styles.result,
                    status.result.startsWith('Failed') && styles.resultError,
                  ]}
                >
                  {status.result}
                </Text>
              )}
              <View style={styles.actions}>
                <Button
                  title="Test Connection"
                  onPress={() => onTest(server)}
                  disabled={status?.testing}
                />
                <Button title="Remove" color="#c0392b" onPress={() => onDelete(server)} />
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#888',
    textTransform: 'uppercase',
    marginTop: 16,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(127,127,127,0.3)',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    marginBottom: 8,
  },
  empty: {
    color: '#888',
  },
  card: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(127,127,127,0.1)',
    marginBottom: 10,
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
  },
  url: {
    fontSize: 12,
    color: '#888',
    marginTop: 2,
  },
  spinner: {
    marginTop: 8,
    alignSelf: 'flex-start',
  },
  result: {
    fontSize: 12,
    color: '#2e8b57',
    marginTop: 6,
  },
  resultError: {
    color: '#c0392b',
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
});
