import { useState } from 'react';
import {
  Button,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { createProject, initDb } from '../db/schema';
import type { ScreenProps } from '../navigation/RootNavigator';

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function CreateProjectScreen({
  navigation,
}: ScreenProps<'CreateProject'>) {
  const [prompt, setPrompt] = useState('');
  const [creating, setCreating] = useState(false);

  const onCreate = async () => {
    if (!prompt.trim()) {
      return;
    }
    setCreating(true);
    await initDb();
    const id = generateId();
    await createProject(id, prompt.trim());
    setCreating(false);
    navigation.replace('ProjectDetail', { projectId: id });
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.label}>What's this video about?</Text>
        <TextInput
          style={styles.input}
          multiline
          numberOfLines={4}
          placeholder="e.g. A quick tip on staying productive while working from home"
          value={prompt}
          onChangeText={setPrompt}
        />
        <Button
          title={creating ? 'Creating...' : 'Create Project'}
          onPress={onCreate}
          disabled={creating || !prompt.trim()}
        />
      </View>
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
  label: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: 'rgba(127,127,127,0.4)',
    borderRadius: 8,
    padding: 12,
    textAlignVertical: 'top',
    marginBottom: 16,
    minHeight: 100,
  },
});
