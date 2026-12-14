import * as RNFS from '@dr.pogodin/react-native-fs';
import { createDownloadTask } from '@kesha-antonov/react-native-background-downloader';
import { extractArchive } from 'react-native-sherpa-onnx/extraction';
import {
  getModelCatalogEntry,
  MODEL_CATALOG,
  type ModelCatalogEntry,
  type ModelFile,
} from './modelCatalog';
import { exceedsAvailableRam, getDeviceProfile } from './deviceProfiler';

export type ModelDownloadProgress = (message: string) => void;

function filePath(file: ModelFile): string {
  return `${RNFS.DocumentDirectoryPath}/${file.filename}`;
}

// A download that gets interrupted can leave a truncated file behind, with
// no reliable error to catch at the time. A marker is only written once a
// file is confirmed complete (and checksum-verified, when known), so a
// half-downloaded file from an earlier attempt is never mistaken for a good
// one — RNFS.exists() alone can't tell the difference.
function markerPath(path: string): string {
  return `${path}.complete`;
}

function extractDirPath(entry: ModelCatalogEntry): string {
  return `${RNFS.DocumentDirectoryPath}/${entry.extractDirName}`;
}

function extractedMarkerPath(entry: ModelCatalogEntry): string {
  return `${extractDirPath(entry)}/.extracted-complete`;
}

// For callers (llm.ts, tts.ts, visuals.ts) that need the on-disk path of a
// downloaded model's file(s) without re-deriving the DocumentDirectoryPath
// convention themselves.
export function getModelFilePaths(modelId: string): string[] {
  const entry = getModelCatalogEntry(modelId);
  return entry.files.map(filePath);
}

export function getModelExtractDir(modelId: string): string {
  const entry = getModelCatalogEntry(modelId);
  if (!entry.extractDirName) {
    throw new Error(`Model "${modelId}" is not an archive model.`);
  }
  return extractDirPath(entry);
}

export async function isModelDownloaded(modelId: string): Promise<boolean> {
  const entry = getModelCatalogEntry(modelId);
  if (entry.isArchive) {
    return RNFS.exists(extractedMarkerPath(entry));
  }
  const checks = await Promise.all(
    entry.files.map(file => RNFS.exists(markerPath(filePath(file)))),
  );
  return checks.every(Boolean);
}

async function verifyChecksum(file: ModelFile): Promise<void> {
  if (!file.sha256) {
    return;
  }
  const actual = await RNFS.hash(filePath(file), 'sha256');
  if (actual.toLowerCase() !== file.sha256.toLowerCase()) {
    await RNFS.unlink(filePath(file)).catch(() => {});
    throw new Error(
      `Checksum mismatch for ${file.filename} — the downloaded file may be corrupt. Try downloading it again.`,
    );
  }
}

// Uses the OS's own background download manager (DownloadManager on
// Android) rather than a plain in-process fetch, so the download survives
// the screen locking or the app going to the background — the gap noted as
// a known follow-up in the Phase 1 doc.
function downloadFileResumable(
  file: ModelFile,
  onProgress?: ModelDownloadProgress,
): Promise<void> {
  const destination = filePath(file);
  return new Promise((resolve, reject) => {
    const task = createDownloadTask({
      id: `model-${file.filename}`,
      url: file.url,
      destination,
    });
    task
      .progress(({ bytesDownloaded, bytesTotal }) => {
        if (bytesTotal > 0) {
          const pct = Math.round((bytesDownloaded / bytesTotal) * 100);
          onProgress?.(`Downloading ${file.filename}: ${pct}%`);
        }
      })
      .done(() => resolve())
      .error(({ error, errorCode }) => {
        reject(new Error(`Download failed (${file.url}): ${error} [${errorCode}]`));
      });
    task.start();
  });
}

async function ensureFileDownloaded(
  file: ModelFile,
  onProgress?: ModelDownloadProgress,
): Promise<void> {
  const path = filePath(file);
  const alreadyVerified = await RNFS.exists(markerPath(path));
  if (alreadyVerified) {
    return;
  }

  await RNFS.unlink(path).catch(() => {});
  await downloadFileResumable(file, onProgress);
  await verifyChecksum(file);
  await RNFS.writeFile(markerPath(path), 'ok');
}

export async function downloadModel(
  modelId: string,
  onProgress?: ModelDownloadProgress,
): Promise<void> {
  const entry = getModelCatalogEntry(modelId);

  for (const file of entry.files) {
    await ensureFileDownloaded(file, onProgress);
  }

  if (entry.isArchive) {
    const alreadyExtracted = await RNFS.exists(extractedMarkerPath(entry));
    if (!alreadyExtracted) {
      onProgress?.(`Extracting ${entry.label}...`);
      const archiveFile = entry.files[0]!;
      const extractResult = await extractArchive(
        {
          modelId: entry.extractDirName!,
          archivePath: filePath(archiveFile),
          format: entry.archiveFormat!,
        },
        RNFS.DocumentDirectoryPath,
      );
      if (!extractResult.success) {
        throw new Error(`${entry.label} extraction failed or was paused.`);
      }
      await RNFS.writeFile(extractedMarkerPath(entry), 'ok');
    }
  }
}

export async function deleteModel(modelId: string): Promise<void> {
  const entry = getModelCatalogEntry(modelId);

  for (const file of entry.files) {
    const path = filePath(file);
    await RNFS.unlink(path).catch(() => {});
    await RNFS.unlink(markerPath(path)).catch(() => {});
  }

  if (entry.isArchive && entry.extractDirName) {
    await RNFS.unlink(extractDirPath(entry)).catch(() => {});
  }
}

// HEAD requests are unreliable on React Native's Android network stack —
// several CDNs (HuggingFace, GitHub release assets) returned no usable
// content-length through it in testing. A ranged GET (fetching just the
// first byte) is the same cost but works consistently, since any host that
// serves large files for resumable download also supports Range.
async function probeContentLength(url: string): Promise<number | null> {
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Range: 'bytes=0-0' },
    });
    const contentRange = response.headers.get('content-range');
    const totalFromRange = contentRange?.match(/\/(\d+)$/)?.[1];
    if (totalFromRange) {
      return Number(totalFromRange);
    }
    const length = response.headers.get('content-length');
    return length ? Number(length) : null;
  } catch {
    return null;
  }
}

// Returns null when the size couldn't be determined (e.g. no network),
// rather than guessing — callers should treat null as "unknown", not "0".
export async function estimateModelSizeBytes(
  modelId: string,
): Promise<number | null> {
  const entry = getModelCatalogEntry(modelId);
  const sizes = await Promise.all(
    entry.files.map(file => probeContentLength(file.url)),
  );
  if (sizes.some(size => size === null)) {
    return null;
  }
  return sizes.reduce((sum: number, size) => sum + (size ?? 0), 0);
}

// Best-effort: if the size can't be determined, this doesn't warn rather
// than blocking the download on an unknown.
export async function checkRamWarning(modelId: string): Promise<boolean> {
  const sizeBytes = await estimateModelSizeBytes(modelId);
  if (sizeBytes === null) {
    return false;
  }
  const profile = await getDeviceProfile();
  return exceedsAvailableRam(profile, sizeBytes);
}

export { MODEL_CATALOG, getModelCatalogEntry };
export type { ModelCatalogEntry, ModelFile } from './modelCatalog';
