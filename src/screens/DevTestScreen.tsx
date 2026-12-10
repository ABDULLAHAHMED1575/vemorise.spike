/**
 * Phase 0 technical spike screen, kept around for manual re-testing.
 * Tests llama.rn, sherpa-onnx and ExecuTorch independently of the
 * real app pipeline.
 *
 * @format
 */

import { useState, useEffect } from 'react';
import {
  ActivityIndicator,
  Button,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import * as RNFS from '@dr.pogodin/react-native-fs';
import { initLlama, type LlamaContext } from 'llama.rn';
import { fileModelPath } from 'react-native-sherpa-onnx';
import { createTTS } from 'react-native-sherpa-onnx/tts';
import { extractArchive } from 'react-native-sherpa-onnx/extraction';
import { useTextToImage, models } from 'react-native-executorch';

const MODEL_URL =
  'https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q8_0.gguf';
const MODEL_FILENAME = 'SmolLM2-135M-Instruct-Q8_0.gguf';
const TEST_PROMPT = 'Write one short sentence about a sunny day.';

const TTS_MODEL_URL =
  'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_0.tar.bz2';
const TTS_ARCHIVE_FILENAME = 'kokoro-multi-lang-v1_0.tar.bz2';
const TTS_MODEL_DIRNAME = 'kokoro-multi-lang-v1_0';
const TTS_TEST_TEXT = 'Hello, this is a test of the local voice engine.';

type Status =
  | 'idle'
  | 'downloading'
  | 'loading-model'
  | 'generating'
  | 'done'
  | 'error';

function DevTestScreen() {
  const isDarkMode = useColorScheme() === 'dark';
  const [status, setStatus] = useState<Status>('idle');
  const [log, setLog] = useState<string>('');
  const [result, setResult] = useState<string>('');
  const [timings, setTimings] = useState<string>('');

  const [ttsStatus, setTtsStatus] = useState<Status>('idle');
  const [ttsLog, setTtsLog] = useState<string>('');
  const [ttsResult, setTtsResult] = useState<string>('');

  const [wantImageModel, setWantImageModel] = useState(false);
  const [imageStatus, setImageStatus] = useState<Status>('idle');
  const [imageResult, setImageResult] = useState<string>('');

  const {
    isReady: imageModelReady,
    error: imageModelError,
    downloadProgress: imageDownloadProgress,
    generate: generateImage,
  } = useTextToImage(models.textToImage.SDXS_512_DREAMSHAPER.XNNPACK_INT8, {
    preventLoad: !wantImageModel,
  });

  const appendLog = (line: string) => {
    setLog(prev => `${prev}${prev ? '\n' : ''}${line}`);
  };

  const appendTtsLog = (line: string) => {
    setTtsLog(prev => `${prev}${prev ? '\n' : ''}${line}`);
  };

  const runTest = async () => {
    setResult('');
    setTimings('');
    setLog('');
    let context: LlamaContext | undefined;

    try {
      const modelPath = `${RNFS.DocumentDirectoryPath}/${MODEL_FILENAME}`;
      const exists = await RNFS.exists(modelPath);

      if (!exists) {
        setStatus('downloading');
        appendLog(`Downloading model (~140 MB) to:\n${modelPath}`);
        const { promise } = RNFS.downloadFile({
          fromUrl: MODEL_URL,
          toFile: modelPath,
          progressDivider: 10,
          progress: res => {
            const pct = Math.round(
              (res.bytesWritten / res.contentLength) * 100,
            );
            appendLog(`Download progress: ${pct}%`);
          },
        });
        const downloadResult = await promise;
        if (downloadResult.statusCode !== 200) {
          throw new Error(
            `Model download failed with status ${downloadResult.statusCode}`,
          );
        }
        appendLog('Download complete.');
      } else {
        appendLog('Model already downloaded, skipping fetch.');
      }

      setStatus('loading-model');
      appendLog('Initializing llama.rn context...');
      const start = Date.now();
      context = await initLlama({
        model: modelPath,
        use_mlock: true,
        n_ctx: 2048,
        n_gpu_layers: 0,
      });
      appendLog(`Model loaded in ${((Date.now() - start) / 1000).toFixed(1)}s`);

      setStatus('generating');
      appendLog(`Running prompt: "${TEST_PROMPT}"`);
      const completion = await context.completion({
        messages: [{ role: 'user', content: TEST_PROMPT }],
        n_predict: 80,
        stop: ['<|im_end|>', '<|endoftext|>'],
      });

      setResult(completion.text);
      setTimings(JSON.stringify(completion.timings, null, 2));
      setStatus('done');
    } catch (err) {
      appendLog(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
      setStatus('error');
    } finally {
      await context?.release();
    }
  };

  const runTtsTest = async () => {
    setTtsResult('');
    setTtsLog('');

    try {
      const modelDir = `${RNFS.DocumentDirectoryPath}/${TTS_MODEL_DIRNAME}`;
      const archivePath = `${RNFS.DocumentDirectoryPath}/${TTS_ARCHIVE_FILENAME}`;
      const modelFileCheckPath = `${modelDir}/model.onnx`;
      const alreadyExtracted = await RNFS.exists(modelFileCheckPath);

      if (!alreadyExtracted) {
        setTtsStatus('downloading');
        appendTtsLog(`Downloading TTS model (~334 MB) to:\n${archivePath}`);
        const { promise } = RNFS.downloadFile({
          fromUrl: TTS_MODEL_URL,
          toFile: archivePath,
          progressDivider: 10,
          progress: res => {
            const pct = Math.round(
              (res.bytesWritten / res.contentLength) * 100,
            );
            appendTtsLog(`Download progress: ${pct}%`);
          },
        });
        const downloadResult = await promise;
        if (downloadResult.statusCode !== 200) {
          throw new Error(
            `TTS model download failed with status ${downloadResult.statusCode}`,
          );
        }
        appendTtsLog('Download complete. Extracting archive...');

        const extractResult = await extractArchive(
          {
            modelId: TTS_MODEL_DIRNAME,
            archivePath,
            format: 'tar.bz2',
          },
          RNFS.DocumentDirectoryPath,
        );
        if (!extractResult.success) {
          throw new Error('Extraction failed or was paused.');
        }
        appendTtsLog('Extraction complete.');
        await RNFS.unlink(archivePath);
      } else {
        appendTtsLog('Model already extracted, skipping download.');
      }

      setTtsStatus('loading-model');
      appendTtsLog('Initializing sherpa-onnx TTS (kokoro, auto-detect)...');
      const tts = await createTTS({
        modelPath: fileModelPath(modelDir),
        modelType: 'kokoro',
        numThreads: 2,
      });
      const [sampleRate, numSpeakers] = await Promise.all([
        tts.getSampleRate(),
        tts.getNumSpeakers(),
      ]);
      appendTtsLog(`TTS ready: ${numSpeakers} speakers, ${sampleRate}Hz`);

      setTtsStatus('generating');
      appendTtsLog(`Generating speech for: "${TTS_TEST_TEXT}"`);
      const speechResult = await tts.generateSpeech(TTS_TEST_TEXT, {
        sid: 0,
      });

      setTtsResult(
        `Samples generated: ${speechResult.samples.length}\nSample rate: ${speechResult.sampleRate}Hz\nDuration: ${(speechResult.samples.length / speechResult.sampleRate).toFixed(2)}s`,
      );
      setTtsStatus('done');
      await tts.destroy();
    } catch (err) {
      appendTtsLog(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
      setTtsStatus('error');
    }
  };

  const runImageTest = async () => {
    setImageResult('');
    if (!wantImageModel) {
      setWantImageModel(true);
      setImageStatus('downloading');
      return;
    }
    if (!imageModelReady || !generateImage) {
      return;
    }
    try {
      setImageStatus('generating');
      const start = Date.now();
      const image = await generateImage(
        'a small keyframe of a sunny beach, digital art',
      );
      const elapsed = ((Date.now() - start) / 1000).toFixed(1);
      setImageResult(
        `Generated ${image.width}x${image.height} image (${image.format}) in ${elapsed}s\nBuffer size: ${image.data.length} bytes`,
      );
      setImageStatus('done');
      // Unload the model: useTextToImage exposes no direct dispose(), so
      // toggling preventLoad (via wantImageModel) back off is how its docs
      // say to release the native resources.
      setWantImageModel(false);
    } catch (err) {
      setImageResult(
        `ERROR: ${err instanceof Error ? err.message : String(err)}`,
      );
      setImageStatus('error');
    }
  };

  useEffect(() => {
    if (wantImageModel && imageModelReady && imageStatus === 'downloading') {
      runImageTest();
    }
  }, [wantImageModel, imageModelReady, imageStatus]);

  useEffect(() => {
    if (imageModelError) {
      setImageResult(`ERROR: ${imageModelError.message}`);
      setImageStatus('error');
    }
  }, [imageModelError]);

  const isBusy =
    status === 'downloading' ||
    status === 'loading-model' ||
    status === 'generating';

  const isImageBusy =
    imageStatus === 'downloading' || imageStatus === 'generating';

  const isTtsBusy =
    ttsStatus === 'downloading' ||
    ttsStatus === 'loading-model' ||
    ttsStatus === 'generating';

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Vemorise — Phase 0 Spike</Text>
        <Text style={styles.subtitle}>llama.rn local LLM test</Text>

        <View style={styles.buttonRow}>
          <Button
            title={isBusy ? 'Running…' : 'Run Test Prompt'}
            onPress={runTest}
            disabled={isBusy}
          />
        </View>

        {isBusy && (
          <View style={styles.statusRow}>
            <ActivityIndicator style={styles.spinner} />
            <Text style={styles.statusText}>{status}</Text>
          </View>
        )}

        {log.length > 0 && (
          <View style={styles.block}>
            <Text style={styles.blockTitle}>Log</Text>
            <Text style={styles.logText}>{log}</Text>
          </View>
        )}

        {result.length > 0 && (
          <View style={styles.block}>
            <Text style={styles.blockTitle}>Model Output</Text>
            <Text style={styles.resultText}>{result}</Text>
          </View>
        )}

        {timings.length > 0 && (
          <View style={styles.block}>
            <Text style={styles.blockTitle}>Timings</Text>
            <Text style={styles.logText}>{timings}</Text>
          </View>
        )}

        <View style={styles.divider} />
        <Text style={styles.subtitle}>sherpa-onnx local TTS test</Text>

        <View style={styles.buttonRow}>
          <Button
            title={isTtsBusy ? 'Running…' : 'Run TTS Test'}
            onPress={runTtsTest}
            disabled={isTtsBusy}
          />
        </View>

        {isTtsBusy && (
          <View style={styles.statusRow}>
            <ActivityIndicator style={styles.spinner} />
            <Text style={styles.statusText}>{ttsStatus}</Text>
          </View>
        )}

        {ttsLog.length > 0 && (
          <View style={styles.block}>
            <Text style={styles.blockTitle}>TTS Log</Text>
            <Text style={styles.logText}>{ttsLog}</Text>
          </View>
        )}

        {ttsResult.length > 0 && (
          <View style={styles.block}>
            <Text style={styles.blockTitle}>TTS Output</Text>
            <Text style={styles.logText}>{ttsResult}</Text>
          </View>
        )}

        <View style={styles.divider} />
        <Text style={styles.subtitle}>ExecuTorch image generation test</Text>

        <View style={styles.buttonRow}>
          <Button
            title={isImageBusy ? 'Running…' : 'Run Image Test'}
            onPress={runImageTest}
            disabled={isImageBusy}
          />
        </View>

        {isImageBusy && (
          <View style={styles.statusRow}>
            <ActivityIndicator style={styles.spinner} />
            <Text style={styles.statusText}>
              {imageStatus}
              {imageStatus === 'downloading'
                ? ` ${Math.round(imageDownloadProgress * 100)}%`
                : ''}
            </Text>
          </View>
        )}

        {imageResult.length > 0 && (
          <View style={styles.block}>
            <Text style={styles.blockTitle}>Image Test Result</Text>
            <Text style={styles.logText}>{imageResult}</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 16,
  },
  buttonRow: {
    marginBottom: 12,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  spinner: {
    marginRight: 8,
  },
  statusText: {
    fontSize: 14,
  },
  block: {
    marginTop: 16,
    padding: 12,
    backgroundColor: 'rgba(127,127,127,0.1)',
    borderRadius: 8,
  },
  blockTitle: {
    fontWeight: '700',
    marginBottom: 6,
  },
  logText: {
    fontFamily: 'monospace',
    fontSize: 12,
  },
  resultText: {
    fontSize: 15,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(127,127,127,0.3)',
    marginVertical: 20,
  },
});

export default DevTestScreen;
