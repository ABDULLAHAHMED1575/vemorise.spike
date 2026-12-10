/**
 * Vemorise Spike — Phase 0 technical spike
 * Tests llama.rn: downloads a small GGUF model and runs one completion.
 *
 * @format
 */

import { useState } from 'react';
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

const MODEL_URL =
  'https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q8_0.gguf';
const MODEL_FILENAME = 'SmolLM2-135M-Instruct-Q8_0.gguf';
const TEST_PROMPT = 'Write one short sentence about a sunny day.';

type Status =
  | 'idle'
  | 'downloading'
  | 'loading-model'
  | 'generating'
  | 'done'
  | 'error';

function App() {
  const isDarkMode = useColorScheme() === 'dark';
  const [status, setStatus] = useState<Status>('idle');
  const [log, setLog] = useState<string>('');
  const [result, setResult] = useState<string>('');
  const [timings, setTimings] = useState<string>('');

  const appendLog = (line: string) => {
    setLog(prev => `${prev}${prev ? '\n' : ''}${line}`);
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

  const isBusy =
    status === 'downloading' ||
    status === 'loading-model' ||
    status === 'generating';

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
});

export default App;
