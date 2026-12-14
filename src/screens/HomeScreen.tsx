import { useCallback, useState } from 'react';
import {
  Button,
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { initDb, listProjects, type Project } from '../db/schema';
import type { ScreenProps } from '../navigation/RootNavigator';

export default function HomeScreen({ navigation }: ScreenProps<'Home'>) {
  const [projects, setProjects] = useState<Project[]>([]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        await initDb();
        const list = await listProjects();
        if (!cancelled) {
          setProjects(list);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Button
          title="New Project"
          onPress={() => navigation.navigate('CreateProject')}
        />
        <Button
          title="API Keys"
          onPress={() => navigation.navigate('ApiKeys')}
        />
        <Button
          title="Device Info"
          onPress={() => navigation.navigate('DeviceInfo')}
        />
        <Button
          title="Models"
          onPress={() => navigation.navigate('Models')}
        />
        <Button
          title="MCP Servers"
          onPress={() => navigation.navigate('McpServers')}
        />
        <Button
          title="Dev Tests"
          onPress={() => navigation.navigate('DevTests')}
        />
      </View>

      <FlatList
        data={projects}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>
            No projects yet. Tap "New Project" to create one.
          </Text>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.item}
            onPress={() =>
              navigation.navigate('ProjectDetail', { projectId: item.id })
            }
          >
            <Text style={styles.itemPrompt} numberOfLines={1}>
              {item.prompt}
            </Text>
            <Text style={styles.itemStage}>{item.stage}</Text>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: 8,
    padding: 16,
  },
  list: {
    padding: 16,
  },
  empty: {
    textAlign: 'center',
    color: '#888',
    marginTop: 40,
  },
  item: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(127,127,127,0.1)',
    marginBottom: 8,
  },
  itemPrompt: {
    fontSize: 15,
    fontWeight: '600',
  },
  itemStage: {
    fontSize: 12,
    color: '#888',
    marginTop: 4,
    textTransform: 'uppercase',
  },
});
