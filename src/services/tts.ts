import * as RNFS from '@dr.pogodin/react-native-fs';
import { fileModelPath } from 'react-native-sherpa-onnx';
import { createTTS, saveAudioToFile } from 'react-native-sherpa-onnx/tts';
import { extractArchive } from 'react-native-sherpa-onnx/extraction';

// Kokoro multi-lang v1.0, already verified working from the Phase 0 spike.
const TTS_MODEL_URL =
  'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2';
const TTS_ARCHIVE_FILENAME = 'kokoro-multi-lang-v1_0.tar.bz2';
const TTS_MODEL_DIRNAME = 'kokoro-multi-lang-v1_0';

export type VoiceoverProgress = (message: string) => void;

async function ensureTtsModelExtracted(onProgress?: VoiceoverProgress) {
  const modelDir = `${RNFS.DocumentDirectoryPath}/${TTS_MODEL_DIRNAME}`;
  const archivePath = `${RNFS.DocumentDirectoryPath}/${TTS_ARCHIVE_FILENAME}`;
  const modelFileCheckPath = `${modelDir}/model.onnx`;
  const alreadyExtracted = await RNFS.exists(modelFileCheckPath);

  if (!alreadyExtracted) {
    onProgress?.('Downloading voice model...');
    const { promise } = RNFS.downloadFile({
      fromUrl: TTS_MODEL_URL,
      toFile: archivePath,
      progressDivider: 10,
      progress: res => {
        const pct = Math.round((res.bytesWritten / res.contentLength) * 100);
        onProgress?.(`Downloading voice model: ${pct}%`);
      },
    });
    const result = await promise;
    if (result.statusCode !== 200) {
      throw new Error(`Voice model download failed with status ${result.statusCode}`);
    }

    onProgress?.('Extracting voice model...');
    const extractResult = await extractArchive(
      {
        modelId: TTS_MODEL_DIRNAME,
        archivePath,
        format: 'tar.bz2',
      },
      RNFS.DocumentDirectoryPath,
    );
    if (!extractResult.success) {
      throw new Error('Voice model extraction failed or was paused.');
    }
    await RNFS.unlink(archivePath);
  }

  return modelDir;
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
