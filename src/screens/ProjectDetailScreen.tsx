import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Button,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getProject, updateProjectStage, type Project } from '../db/schema';
import { generateScript } from '../services/llm';
import type { ScreenProps } from '../navigation/RootNavigator';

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

        <View style={styles.buttonRow}>
          <Button
            title={busy ? 'Working...' : 'Generate Script'}
            onPress={onGenerateScript}
            disabled={busy}
          />
        </View>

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
});
