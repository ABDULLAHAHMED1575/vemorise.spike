import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Button,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  MODEL_CATALOG,
  checkRamWarning,
  deleteModel,
  downloadModel,
  estimateModelSizeBytes,
  isModelDownloaded,
  type ModelCatalogEntry,
} from '../services/modelManager';

type ModelRowState = {
  downloaded: boolean;
  sizeBytes: number | null;
  ramWarning: boolean;
  busy: boolean;
  progress: string | null;
};

function formatBytes(bytes: number | null): string {
  if (bytes === null) {
    return 'Unknown size';
  }
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(1)} GB`;
  }
  return `${Math.round(mb)} MB`;
}

export default function ModelsScreen() {
  const [rows, setRows] = useState<Record<string, ModelRowState>>({});

  const refreshOne = useCallback(async (entry: ModelCatalogEntry) => {
    const [downloaded, sizeBytes, ramWarning] = await Promise.all([
      isModelDownloaded(entry.id),
      estimateModelSizeBytes(entry.id),
      checkRamWarning(entry.id),
    ]);
    setRows(prev => ({
      ...prev,
      [entry.id]: {
        downloaded,
        sizeBytes,
        ramWarning,
        busy: false,
        progress: null,
      },
    }));
  }, []);

  useFocusEffect(
    useCallback(() => {
      MODEL_CATALOG.forEach(entry => {
        refreshOne(entry);
      });
    }, [refreshOne]),
  );

  const setBusy = (modelId: string, busy: boolean, progress: string | null = null) => {
    setRows(prev => ({
      ...prev,
      [modelId]: {
        ...(prev[modelId] ?? {
          downloaded: false,
          sizeBytes: null,
          ramWarning: false,
          busy: false,
          progress: null,
        }),
        busy,
        progress,
      },
    }));
  };

  const onDownload = async (entry: ModelCatalogEntry) => {
    setBusy(entry.id, true, 'Starting...');
    try {
      await downloadModel(entry.id, message => setBusy(entry.id, true, message));
      await refreshOne(entry);
    } catch (err) {
      setBusy(entry.id, false, null);
      Alert.alert(
        'Download failed',
        err instanceof Error ? err.message : String(err),
      );
    }
  };

  const onDelete = (entry: ModelCatalogEntry) => {
    Alert.alert(
      `Delete ${entry.label}?`,
      'You can download it again later, but any project using it will need it re-downloaded first.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setBusy(entry.id, true, 'Deleting...');
            await deleteModel(entry.id);
            await refreshOne(entry);
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.list}>
        {MODEL_CATALOG.map(entry => {
          const row = rows[entry.id];
          return (
            <View key={entry.id} style={styles.card}>
              <Text style={styles.label}>{entry.label}</Text>
              <Text style={styles.stage}>{entry.stage.toUpperCase()}</Text>

              {!row ? (
                <ActivityIndicator style={styles.spinner} />
              ) : (
                <>
                  <Text style={styles.detail}>
                    {formatBytes(row.sizeBytes)} ·{' '}
                    {row.downloaded ? 'Downloaded ✓' : 'Not downloaded'}
                  </Text>
                  {row.ramWarning && (
                    <Text style={styles.warning}>
                      ⚠ May not fit comfortably in available RAM on this device
                    </Text>
                  )}
                  {row.progress && (
                    <Text style={styles.progress}>{row.progress}</Text>
                  )}
                  <View style={styles.actions}>
                    {row.busy ? (
                      <ActivityIndicator />
                    ) : (
                      <>
                        <Button
                          title={row.downloaded ? 'Re-download' : 'Download'}
                          onPress={() => onDownload(entry)}
                        />
                        {row.downloaded && (
                          <Button
                            title="Delete"
                            color="#c0392b"
                            onPress={() => onDelete(entry)}
                          />
                        )}
                      </>
                    )}
                  </View>
                </>
              )}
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
  list: {
    padding: 16,
  },
  card: {
    padding: 14,
    borderRadius: 8,
    backgroundColor: 'rgba(127,127,127,0.1)',
    marginBottom: 12,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
  },
  stage: {
    fontSize: 11,
    color: '#888',
    marginTop: 2,
    marginBottom: 8,
  },
  detail: {
    fontSize: 13,
    color: '#555',
  },
  warning: {
    fontSize: 12,
    color: '#c0392b',
    marginTop: 4,
  },
  progress: {
    fontSize: 12,
    color: '#2980b9',
    marginTop: 4,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  spinner: {
    marginTop: 8,
  },
});
