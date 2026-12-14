import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Button,
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getProject, updateProjectStage, type Project } from '../db/schema';
import { generateScript } from '../services/llm';
import { generateVoiceover } from '../services/tts';
import { generateKeyframes } from '../services/visuals';
import { composeVideo } from '../services/video';
import {
  startBackgroundExecution,
  stopBackgroundExecution,
} from '../services/backgroundExecution';
import { shareAudioFile } from 'react-native-sherpa-onnx/tts';
import type { ScreenProps } from '../navigation/RootNavigator';

type StepStatus = 'done' | 'current' | 'pending';

type PipelineStep = {
  label: string;
  status: StepStatus;
  note?: string;
};

function getPipelineSteps(project: Project): PipelineStep[] {
  const done = [
    !!project.scriptText,
    !!project.audioPath,
    !!(project.keyframePaths && project.keyframePaths.length > 0),
    project.stage === 'done',
  ];
  const labels = ['Script', 'Voiceover', 'Keyframes', 'Merge into video'];
  const notes: (string | undefined)[] = [undefined, undefined, undefined, 'no captions yet'];
  const firstNotDone = done.findIndex(d => !d);

  return labels.map((label, i) => ({
    label,
    note: notes[i],
    status: done[i] ? 'done' : i === firstNotDone ? 'current' : 'pending',
  }));
}

export default function ProjectDetailScreen({
  route,
}: ScreenProps<'ProjectDetail'>) {
  const { projectId } = route.params;
  const [project, setProject] = useState<Project | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    const p = await getProject(projectId);
    setProject(p);
  }, [projectId]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const onGenerateScript = async () => {
    if (!project) {
      return;
    }
    setBusy(true);
    setError('');
    setProgress('Starting...');
    await startBackgroundExecution('Vemorise', 'Generating script...');
    try {
      const script = await generateScript(project.prompt, setProgress);
      await updateProjectStage(project.id, 'script', { scriptText: script });
      await reload();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      await updateProjectStage(project.id, 'failed', { errorMessage: message });
      await reload();
    } finally {
      setBusy(false);
      setProgress('');
      await stopBackgroundExecution();
    }
  };

  const onGenerateVoiceover = async () => {
    if (!project || !project.scriptText) {
      return;
    }
    setBusy(true);
    setError('');
    setProgress('Starting...');
    await startBackgroundExecution('Vemorise', 'Generating voiceover...');
    try {
      const audioPath = await generateVoiceover(
        project.id,
        project.scriptText,
        setProgress,
      );
      await updateProjectStage(project.id, 'audio', { audioPath });
      await reload();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      await updateProjectStage(project.id, 'failed', { errorMessage: message });
      await reload();
    } finally {
      setBusy(false);
      setProgress('');
      await stopBackgroundExecution();
    }
  };

  const onGenerateKeyframes = async () => {
    if (!project || !project.scriptText) {
      return;
    }
    setBusy(true);
    setError('');
    setProgress('Starting...');
    await startBackgroundExecution('Vemorise', 'Generating keyframes...');
    try {
      const keyframePaths = await generateKeyframes(
        project.id,
        project.scriptText,
        setProgress,
      );
      await updateProjectStage(project.id, 'visuals', { keyframePaths });
      await reload();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      await updateProjectStage(project.id, 'failed', { errorMessage: message });
      await reload();
    } finally {
      setBusy(false);
      setProgress('');
      await stopBackgroundExecution();
    }
  };

  const onGenerateVideo = async () => {
    if (!project || !project.keyframePaths || !project.scriptText || !project.audioPath) {
      return;
    }
    setBusy(true);
    setError('');
    setProgress('Merging keyframes + audio + captions into video...');
    await startBackgroundExecution('Vemorise', 'Generating video...');
    try {
      const videoPath = await composeVideo(
        project.id,
        project.keyframePaths,
        project.scriptText,
        project.audioPath,
      );
      await updateProjectStage(project.id, 'done', { videoPath });
      await reload();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      await updateProjectStage(project.id, 'failed', { errorMessage: message });
      await reload();
    } finally {
      setBusy(false);
      setProgress('');
      await stopBackgroundExecution();
    }
  };

  const onPlayVideo = async () => {
    if (!project?.videoPath) {
      return;
    }
    try {
      await shareAudioFile(project.videoPath, 'video/mp4');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
    }
  };

  const onPlayVoiceover = async () => {
    if (!project?.audioPath) {
      return;
    }
    try {
      await shareAudioFile(project.audioPath, 'audio/wav');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
    }
  };

  if (!project) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator style={styles.loading} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.label}>Prompt</Text>
        <Text style={styles.prompt}>{project.prompt}</Text>

        <Text style={styles.label}>Stage</Text>
        <Text style={styles.stage}>{project.stage}</Text>

        <View style={styles.block}>
          <Text style={styles.label}>Pipeline</Text>
          {getPipelineSteps(project).map(step => (
            <View key={step.label} style={styles.stepRow}>
              <Text
                style={[
                  styles.stepIcon,
                  step.status === 'done' && styles.stepIconDone,
                  step.status === 'current' && styles.stepIconCurrent,
                ]}
              >
                {step.status === 'done' ? '✓' : step.status === 'current' ? '●' : '○'}
              </Text>
              <Text
                style={[
                  styles.stepLabel,
                  step.status === 'pending' && styles.stepLabelPending,
                ]}
              >
                {step.label}
                {step.note ? ` (${step.note})` : ''}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.buttonRow}>
          <Button
            title={busy ? 'Working...' : 'Generate Script'}
            onPress={onGenerateScript}
            disabled={busy}
          />
        </View>

        {project.scriptText && (
          <View style={styles.buttonRow}>
            <Button
              title={busy ? 'Working...' : 'Generate Voiceover'}
              onPress={onGenerateVoiceover}
              disabled={busy}
            />
          </View>
        )}

        {project.scriptText && (
          <View style={styles.buttonRow}>
            <Button
              title={busy ? 'Working...' : 'Generate Keyframes'}
              onPress={onGenerateKeyframes}
              disabled={busy}
            />
          </View>
        )}

        {project.keyframePaths && project.audioPath && (
          <View style={styles.buttonRow}>
            <Button
              title={busy ? 'Working...' : 'Generate Video'}
              onPress={onGenerateVideo}
              disabled={busy}
            />
          </View>
        )}

        {busy && (
          <View style={styles.statusRow}>
            <ActivityIndicator style={styles.spinner} />
            <Text style={styles.statusText}>{progress}</Text>
          </View>
        )}

        {error.length > 0 && (
          <View style={styles.errorBlock}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {project.scriptText && (
          <View style={styles.block}>
            <Text style={styles.label}>Script</Text>
            <Text style={styles.scriptText}>{project.scriptText}</Text>
          </View>
        )}

        {project.audioPath && (
          <View style={styles.block}>
            <Text style={styles.label}>Voiceover</Text>
            <View style={styles.buttonRow}>
              <Button title="Play Voiceover" onPress={onPlayVoiceover} />
            </View>
          </View>
        )}

        {project.keyframePaths && project.keyframePaths.length > 0 && (
          <View style={styles.block}>
            <Text style={styles.label}>Keyframes</Text>
            <ScrollView horizontal contentContainerStyle={styles.keyframeRow}>
              {project.keyframePaths.map(path => (
                <Image
                  key={path}
                  source={{ uri: `file://${path}` }}
                  style={styles.keyframe}
                />
              ))}
            </ScrollView>
          </View>
        )}

        {project.videoPath && (
          <View style={styles.block}>
            <Text style={styles.label}>Video</Text>
            <View style={styles.buttonRow}>
              <Button title="Play Video" onPress={onPlayVideo} />
            </View>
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
  loading: {
    marginTop: 40,
  },
  content: {
    padding: 16,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#888',
    textTransform: 'uppercase',
    marginTop: 16,
    marginBottom: 4,
  },
  prompt: {
    fontSize: 16,
  },
  stage: {
    fontSize: 16,
    textTransform: 'capitalize',
  },
  buttonRow: {
    marginTop: 20,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  spinner: {
    marginRight: 8,
  },
  statusText: {
    fontSize: 13,
    color: '#888',
  },
  errorBlock: {
    marginTop: 12,
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(200,50,50,0.1)',
  },
  errorText: {
    color: '#c0392b',
  },
  block: {
    marginTop: 8,
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(127,127,127,0.1)',
  },
  scriptText: {
    fontSize: 15,
    lineHeight: 22,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  stepIcon: {
    width: 20,
    fontSize: 15,
    color: '#bbb',
  },
  stepIconDone: {
    color: '#2e8b57',
  },
  stepIconCurrent: {
    color: '#1565c0',
  },
  stepLabel: {
    fontSize: 15,
  },
  stepLabelPending: {
    color: '#999',
  },
  keyframeRow: {
    gap: 8,
  },
  keyframe: {
    width: 120,
    height: 120,
    borderRadius: 8,
    backgroundColor: 'rgba(127,127,127,0.2)',
  },
});
