import * as RNFS from '@dr.pogodin/react-native-fs';
import { fileModelPath } from 'react-native-sherpa-onnx';
import { createTTS, saveAudioToFile } from 'react-native-sherpa-onnx/tts';
import {
  downloadModel,
  getModelExtractDir,
  isModelDownloaded,
} from './modelManager';

// Kokoro multi-lang v1.0, already verified working from the Phase 0 spike.
const MODEL_ID = 'kokoro-multi-lang-v1';

export type VoiceoverProgress = (message: string) => void;

async function ensureTtsModelExtracted(
  onProgress?: VoiceoverProgress,
): Promise<string> {
  const downloaded = await isModelDownloaded(MODEL_ID);
  if (!downloaded) {
    onProgress?.('Downloading voice model...');
    await downloadModel(MODEL_ID, onProgress);
  }
  return getModelExtractDir(MODEL_ID);
}

export async function generateVoiceover(
  projectId: string,
  scriptText: string,
  onProgress?: VoiceoverProgress,
): Promise<string> {
  const modelDir = await ensureTtsModelExtracted(onProgress);

  onProgress?.('Loading voice engine...');
  const tts = await createTTS({
    modelPath: fileModelPath(modelDir),
    modelType: 'kokoro',
    numThreads: 2,
  });

  try {
    onProgress?.('Generating voiceover...');
    const audio = await tts.generateSpeech(scriptText, { sid: 0 });

    const audioDir = `${RNFS.DocumentDirectoryPath}/audio`;
    await RNFS.mkdir(audioDir);
    const audioPath = `${audioDir}/${projectId}.wav`;

    onProgress?.('Saving audio...');
    await saveAudioToFile(audio, audioPath);

    return audioPath;
  } finally {
    await tts.destroy();
  }
}
