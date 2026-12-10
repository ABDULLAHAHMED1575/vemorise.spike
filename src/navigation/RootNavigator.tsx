import { NavigationContainer } from '@react-navigation/native';
import {
  createNativeStackNavigator,
  type NativeStackScreenProps,
} from '@react-navigation/native-stack';
import HomeScreen from '../screens/HomeScreen';
import CreateProjectScreen from '../screens/CreateProjectScreen';
import ProjectDetailScreen from '../screens/ProjectDetailScreen';
import DevTestScreen from '../screens/DevTestScreen';

export type RootStackParamList = {
  Home: undefined;
  CreateProject: undefined;
  ProjectDetail: { projectId: string };
  DevTests: undefined;
};

export type ScreenProps<RouteName extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, RouteName>;

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Home">
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={{ title: 'Vemorise' }}
        />
        <Stack.Screen
          name="CreateProject"
          component={CreateProjectScreen}
          options={{ title: 'New Project' }}
        />
        <Stack.Screen
          name="ProjectDetail"
          component={ProjectDetailScreen}
          options={{ title: 'Project' }}
        />
        <Stack.Screen
          name="DevTests"
          component={DevTestScreen}
          options={{ title: 'Dev Tests (Phase 0)' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
