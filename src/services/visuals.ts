import * as RNFS from '@dr.pogodin/react-native-fs';
import { createSdxsTextToImage } from 'react-native-executorch';
import { encodeRgbaToPng } from '../utils/png';
import { downloadModel, getModelFilePaths, isModelDownloaded } from './modelManager';

const MODEL_ID = 'sdxs-512-dreamshaper';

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

async function ensureImageModelDownloaded(
  onProgress?: VisualsProgress,
): Promise<{ modelPath: string; tokenizerPath: string }> {
  const downloaded = await isModelDownloaded(MODEL_ID);
  if (!downloaded) {
    await downloadModel(MODEL_ID, onProgress);
  }
  const [modelPath, tokenizerPath] = getModelFilePaths(MODEL_ID);
  return { modelPath: modelPath!, tokenizerPath: tokenizerPath! };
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
