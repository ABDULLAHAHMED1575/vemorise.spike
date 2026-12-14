import { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { getDeviceProfile, type DeviceProfile } from '../services/deviceProfiler';

function formatBytes(bytes: number): string {
  const gb = bytes / (1024 * 1024 * 1024);
  return `${gb.toFixed(1)} GB`;
}

const TIER_LABELS: Record<DeviceProfile['tier'], string> = {
  budget: 'Budget (≤6GB RAM)',
  mid: 'Mid-range (6-8GB RAM)',
  flagship: 'Flagship (>8GB RAM)',
};

export default function DeviceInfoScreen() {
  const [profile, setProfile] = useState<DeviceProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getDeviceProfile()
      .then(setProfile)
      .catch(err => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  if (error) {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.error}>{error}</Text>
      </SafeAreaView>
    );
  }

  if (!profile) {
    return (
      <SafeAreaView style={styles.container}>
        <Text>Reading device info...</Text>
      </SafeAreaView>
    );
  }

  const rows: Array<[string, string]> = [
    ['Device tier', TIER_LABELS[profile.tier]],
    ['Total RAM', formatBytes(profile.totalRamBytes)],
    ['Available RAM', formatBytes(profile.availableRamBytes)],
    ['Low memory', profile.lowMemory ? 'Yes' : 'No'],
    ['Free storage', formatBytes(profile.freeStorageBytes)],
    ['Total storage', formatBytes(profile.totalStorageBytes)],
    ['Hardware', profile.hardware],
    ['SoC model', profile.socModel ?? 'Unknown (requires Android 12+)'],
    ['SoC manufacturer', profile.socManufacturer ?? 'Unknown (requires Android 12+)'],
    ['Android SDK', String(profile.androidSdkInt)],
  ];

  return (
    <SafeAreaView style={styles.container}>
      {rows.map(([label, value]) => (
        <View key={label} style={styles.row}>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.value}>{value}</Text>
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
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(127,127,127,0.3)',
  },
  label: {
    fontSize: 14,
    color: '#888',
  },
  value: {
    fontSize: 14,
    fontWeight: '600',
  },
  error: {
    color: '#c0392b',
  },
});
