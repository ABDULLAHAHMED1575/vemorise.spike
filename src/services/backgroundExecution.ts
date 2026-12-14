import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

const { PipelineService } = NativeModules as {
  PipelineService: {
    start(title: string, text: string): Promise<void>;
    stop(): Promise<void>;
  };
};

async function ensureNotificationPermission(): Promise<void> {
  if (Platform.OS !== 'android' || Platform.Version < 33) {
    return;
  }
  // Best-effort: a foreground service still runs without this permission,
  // it just won't show a visible notification, so a denial isn't fatal.
  await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
  ).catch(() => {});
}

// Starts an Android foreground service with a persistent notification, so
// the OS — and aggressive OEM battery optimizers (Xiaomi/Oppo/Vivo) — don't
// kill the app process while a pipeline step is running. The actual work is
// still the normal JS promise chain already in flight; this only keeps the
// process alive around it.
export async function startBackgroundExecution(
  title: string,
  text: string,
): Promise<void> {
  if (!PipelineService) {
    return;
  }
  await ensureNotificationPermission();
  await PipelineService.start(title, text);
}

export async function stopBackgroundExecution(): Promise<void> {
  if (!PipelineService) {
    return;
  }
  await PipelineService.stop();
}
