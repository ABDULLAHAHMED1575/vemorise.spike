import * as RNFS from '@dr.pogodin/react-native-fs';
import { NativeModules } from 'react-native';

const { DeviceProfiler } = NativeModules as {
  DeviceProfiler: {
    getMemoryInfo(): Promise<{
      totalRamBytes: number;
      availableRamBytes: number;
      lowMemory: boolean;
      hardware: string;
      androidSdkInt: number;
      socModel: string | null;
      socManufacturer: string | null;
    }>;
  };
};

export type DeviceTier = 'budget' | 'mid' | 'flagship';

export type DeviceProfile = {
  totalRamBytes: number;
  availableRamBytes: number;
  lowMemory: boolean;
  hardware: string;
  androidSdkInt: number;
  socModel: string | null;
  socManufacturer: string | null;
  totalStorageBytes: number;
  freeStorageBytes: number;
  tier: DeviceTier;
};

const GB = 1024 * 1024 * 1024;

// Matches the Phase 3 doc's device tiers: budget 4-6GB / mid-range 8GB /
// flagship 12-16GB RAM. Classified on total RAM since that's the hard
// ceiling for whether a given model can be loaded at all.
function classifyTier(totalRamBytes: number): DeviceTier {
  const totalRamGb = totalRamBytes / GB;
  if (totalRamGb <= 6) {
    return 'budget';
  }
  if (totalRamGb <= 8) {
    return 'mid';
  }
  return 'flagship';
}

export async function getDeviceProfile(): Promise<DeviceProfile> {
  if (!DeviceProfiler) {
    throw new Error(
      'DeviceProfiler native module not found — did the app get rebuilt after it was added?',
    );
  }

  const [memoryInfo, fsInfo] = await Promise.all([
    DeviceProfiler.getMemoryInfo(),
    RNFS.getFSInfo(),
  ]);

  return {
    ...memoryInfo,
    totalStorageBytes: fsInfo.totalSpace,
    freeStorageBytes: fsInfo.freeSpace,
    tier: classifyTier(memoryInfo.totalRamBytes),
  };
}

// Model Manager will call this before loading a model to decide whether to
// warn the user. A model is "risky" if it wouldn't fit alongside the rest
// of the OS/app's own memory use, with a margin of safety.
const RAM_SAFETY_MARGIN = 0.7;

export function exceedsAvailableRam(
  profile: DeviceProfile,
  modelSizeBytes: number,
): boolean {
  return modelSizeBytes > profile.availableRamBytes * RAM_SAFETY_MARGIN;
}
