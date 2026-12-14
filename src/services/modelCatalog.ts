import { models } from 'react-native-executorch';

// Centralizes the model URLs that llm.ts, tts.ts and visuals.ts each
// currently hardcode on their own, so the Model Manager has one place to
// know what a model is, how big it is, and how to verify it downloaded
// correctly.
export type ModelStage = 'script' | 'audio' | 'visuals';

export type ModelFile = {
  url: string;
  filename: string;
  // Populated once a trustworthy sha256 is sourced from the upstream
  // release notes. Left unset rather than guessed — a wrong hash would
  // either reject a good download or (if also wrong in the same way)
  // silently pass a corrupt one, both worse than skipping verification.
  sha256?: string;
};

export type ModelCatalogEntry = {
  id: string;
  label: string;
  stage: ModelStage;
  files: ModelFile[];
  isArchive?: boolean;
  archiveFormat?: 'tar.bz2';
  // Directory name the archive extracts to, under DocumentDirectoryPath.
  extractDirName?: string;
};

const IMAGE_MODEL = models.textToImage.SDXS_512_DREAMSHAPER.XNNPACK_INT8;

export const MODEL_CATALOG: ModelCatalogEntry[] = [
  {
    id: 'smollm2-135m-instruct',
    label: 'SmolLM2 135M Instruct (script model)',
    stage: 'script',
    files: [
      {
        url: 'https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q8_0.gguf',
        filename: 'SmolLM2-135M-Instruct-Q8_0.gguf',
      },
    ],
  },
  {
    id: 'kokoro-multi-lang-v1',
    label: 'Kokoro Multi-lang v1.0 (voice model)',
    stage: 'audio',
    files: [
      {
        url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2',
        filename: 'kokoro-multi-lang-v1_0.tar.bz2',
      },
    ],
    isArchive: true,
    archiveFormat: 'tar.bz2',
    extractDirName: 'kokoro-multi-lang-v1_0',
  },
  {
    id: 'sdxs-512-dreamshaper',
    label: 'SDXS 512 DreamShaper (image model)',
    stage: 'visuals',
    files: [
      {
        url: IMAGE_MODEL.modelPath as string,
        filename: 'sdxs_512_dreamshaper_xnnpack_int8.pte',
      },
      {
        url: IMAGE_MODEL.tokenizerPath,
        filename: 'sdxs_512_dreamshaper_tokenizer.json',
      },
    ],
  },
];

export function getModelCatalogEntry(modelId: string): ModelCatalogEntry {
  const entry = MODEL_CATALOG.find(m => m.id === modelId);
  if (!entry) {
    throw new Error(`Unknown model id: ${modelId}`);
  }
  return entry;
}
