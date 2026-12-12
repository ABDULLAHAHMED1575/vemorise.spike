import * as RNFS from '@dr.pogodin/react-native-fs';
import { createSdxsTextToImage, models } from 'react-native-executorch';
import { encodeRgbaToPng } from '../utils/png';

const IMAGE_MODEL = models.textToImage.SDXS_512_DREAMSHAPER.XNNPACK_INT8;
const MODEL_FILENAME = 'sdxs_512_dreamshaper_xnnpack_int8.pte';
const TOKENIZER_FILENAME = 'sdxs_512_dreamshaper_tokenizer.json';

const MIN_BEATS = 3;
const MAX_BEATS = 5;

export type VisualsProgress = (message: string) => void;

/**
 * Splits a script into 3-5 short visual "beats" to generate one keyframe
 * per beat. This is a simple sentence-grouping heuristic, not an LLM call —
 * good enough for a storyboard of a few keyframes.
 */
export function splitScriptIntoBeats(scriptText: string): string[] {
  const sentences = scriptText
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(s => s.length > 0);

  if (sentences.length === 0) {
    return [scriptText.trim()].filter(Boolean);
  }
  if (sentences.length <= MAX_BEATS) {
    return sentences;
  }

  // Group adjacent sentences evenly into MAX_BEATS beats.
  const beats: string[] = [];
  const perBeat = Math.ceil(sentences.length / MAX_BEATS);
  for (let i = 0; i < sentences.length; i += perBeat) {
    beats.push(sentences.slice(i, i + perBeat).join(' '));
  }
  return beats;
}

/**
 * The exact beats generateKeyframes() produces one keyframe per — sliced to
 * MAX_BEATS and padded up to MIN_BEATS. Exported so callers that need the
 * beat text per keyframe (e.g. captions) stay in sync with the keyframes
 * without re-deriving the split-and-pad logic themselves.
 */
export function getKeyframeBeats(scriptText: string): string[] {
  const beats = splitScriptIntoBeats(scriptText).slice(0, MAX_BEATS);
  while (beats.length < MIN_BEATS && beats.length > 0) {
    beats.push(beats[beats.length - 1]!);
  }
  return beats;
}

// A download that gets interrupted (the screen locks and Android suspends
// the app's network activity, the device runs out of disk space, etc.) can
// leave a truncated file behind, with no reliable error to catch at the
// time. A marker file is only written after the size is verified against
// the server's Content-Length, so a half-downloaded file left from an
// earlier attempt is never mistaken for a complete one — RNFS.exists()
// alone can't tell the difference.
function markerPath(path: string): string {
  return `${path}.complete`;
}

async function downloadIfMissing(
  url: string,
  path: string,
  label: string,
  onProgress?: VisualsProgress,
) {
  const alreadyVerified = await RNFS.exists(markerPath(path));
  if (alreadyVerified) {
    return;
  }

  await RNFS.unlink(path).catch(() => {});

  let expectedBytes = 0;
  const startedAt = Date.now();
  const { promise } = RNFS.downloadFile({
    fromUrl: url,
    toFile: path,
    progressDivider: 5,
    progress: res => {
      expectedBytes = res.contentLength;
      const pct = Math.round((res.bytesWritten / res.contentLength) * 100);
      const elapsed = Math.round((Date.now() - startedAt) / 1000);
      onProgress?.(`Downloading ${label}: ${pct}% (${elapsed}s elapsed)`);
    },
  });
  const result = await promise;

  if (result.statusCode !== 200) {
    await RNFS.unlink(path).catch(() => {});
    throw new Error(`Download failed (${url}) with status ${result.statusCode}`);
  }

  if (expectedBytes > 0) {
    const stat = await RNFS.stat(path);
    if (stat.size !== expectedBytes) {
      await RNFS.unlink(path).catch(() => {});
      throw new Error(
        `Download incomplete (${url}): got ${stat.size} of ${expectedBytes} bytes. ` +
          `This usually happens if the screen locked mid-download — keep the ` +
          `screen on until it finishes, then try again.`,
      );
    }
  }

  await RNFS.writeFile(markerPath(path), 'ok');
}

async function ensureImageModelDownloaded(onProgress?: VisualsProgress) {
  const modelPath = `${RNFS.DocumentDirectoryPath}/${MODEL_FILENAME}`;
  const tokenizerPath = `${RNFS.DocumentDirectoryPath}/${TOKENIZER_FILENAME}`;

  await downloadIfMissing(
    IMAGE_MODEL.modelPath as string,
    modelPath,
    'image model',
    onProgress,
  );
  await downloadIfMissing(
    IMAGE_MODEL.tokenizerPath,
    tokenizerPath,
    'image tokenizer',
    onProgress,
  );

  return { modelPath, tokenizerPath };
}

export async function generateKeyframes(
  projectId: string,
  scriptText: string,
  onProgress?: VisualsProgress,
): Promise<string[]> {
  const beats = getKeyframeBeats(scriptText);

  const { modelPath, tokenizerPath } = await ensureImageModelDownloaded(onProgress);

  onProgress?.('Loading image model...');
  const imageModel = await createSdxsTextToImage({ modelPath, tokenizerPath });

  try {
    const imagesDir = `${RNFS.DocumentDirectoryPath}/images`;
    await RNFS.mkdir(imagesDir);

    const keyframePaths: string[] = [];
    for (let i = 0; i < beats.length; i++) {
      onProgress?.(`Generating keyframe ${i + 1}/${beats.length}...`);
      const image = await imageModel.generate(beats[i]!);
      const channels = image.format === 'rgba' ? 4 : 3;
      const png = encodeRgbaToPng(image.data, image.width, image.height, {
        channels,
      });

      const keyframePath = `${imagesDir}/${projectId}-${i}.png`;
      await RNFS.writeFile(keyframePath, png.buffer as ArrayBuffer);
      keyframePaths.push(keyframePath);
    }

    return keyframePaths;
  } finally {
    imageModel.dispose();
  }
}
