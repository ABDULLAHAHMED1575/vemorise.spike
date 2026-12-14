import { initLlama } from 'llama.rn';
import { downloadModel, getModelFilePaths, isModelDownloaded } from './modelManager';

// TODO: swap for Qwen 2.5 1.5B/3B or Llama 3.2 now that the Model Manager
// exists. SmolLM2 is used here because it's already verified working from
// the Phase 0 spike.
const MODEL_ID = 'smollm2-135m-instruct';

export type ScriptProgress = (message: string) => void;

async function ensureModelDownloaded(onProgress?: ScriptProgress): Promise<string> {
  const downloaded = await isModelDownloaded(MODEL_ID);
  if (!downloaded) {
    onProgress?.('Downloading script model...');
    await downloadModel(MODEL_ID, onProgress);
  }
  return getModelFilePaths(MODEL_ID)[0]!;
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
