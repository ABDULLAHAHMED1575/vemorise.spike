import * as RNFS from '@dr.pogodin/react-native-fs';
import { initLlama } from 'llama.rn';

// TODO: swap for Qwen 2.5 1.5B/3B or Llama 3.2 once the Model Manager
// (resumable downloads, checksums, RAM warnings) exists. SmolLM2 is used
// here because it's already verified working from the Phase 0 spike.
const MODEL_URL =
  'https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q8_0.gguf';
const MODEL_FILENAME = 'SmolLM2-135M-Instruct-Q8_0.gguf';

export type ScriptProgress = (message: string) => void;

async function ensureModelDownloaded(onProgress?: ScriptProgress) {
  const modelPath = `${RNFS.DocumentDirectoryPath}/${MODEL_FILENAME}`;
  const exists = await RNFS.exists(modelPath);

  if (!exists) {
    onProgress?.('Downloading script model...');
    const { promise } = RNFS.downloadFile({
      fromUrl: MODEL_URL,
      toFile: modelPath,
      progressDivider: 10,
      progress: res => {
        const pct = Math.round((res.bytesWritten / res.contentLength) * 100);
        onProgress?.(`Downloading script model: ${pct}%`);
      },
    });
    const result = await promise;
    if (result.statusCode !== 200) {
      throw new Error(`Model download failed with status ${result.statusCode}`);
    }
  }

  return modelPath;
}

export async function generateScript(
  prompt: string,
  onProgress?: ScriptProgress,
): Promise<string> {
  const modelPath = await ensureModelDownloaded(onProgress);

  onProgress?.('Loading script model...');
  const context = await initLlama({
    model: modelPath,
    use_mlock: true,
    n_ctx: 2048,
    n_gpu_layers: 0,
  });

  try {
    onProgress?.('Writing script...');
    const completion = await context.completion({
      messages: [
        {
          role: 'system',
          content:
            'You write short video scripts: 3-5 sentences, simple spoken language, no stage directions.',
        },
        { role: 'user', content: prompt },
      ],
      n_predict: 200,
      stop: ['<|im_end|>', '<|endoftext|>'],
    });
    return completion.text.trim();
  } finally {
    await context.release();
  }
}
