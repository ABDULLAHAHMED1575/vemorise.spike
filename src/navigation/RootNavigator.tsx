import { NavigationContainer } from '@react-navigation/native';
import {
  createNativeStackNavigator,
  type NativeStackScreenProps,
} from '@react-navigation/native-stack';
import HomeScreen from '../screens/HomeScreen';
import CreateProjectScreen from '../screens/CreateProjectScreen';
import ProjectDetailScreen from '../screens/ProjectDetailScreen';
import DevTestScreen from '../screens/DevTestScreen';
import ApiKeysScreen from '../screens/ApiKeysScreen';
import DeviceInfoScreen from '../screens/DeviceInfoScreen';
import ModelsScreen from '../screens/ModelsScreen';
import McpServersScreen from '../screens/McpServersScreen';

export type RootStackParamList = {
  Home: undefined;
  CreateProject: undefined;
  ProjectDetail: { projectId: string };
  DevTests: undefined;
  ApiKeys: undefined;
  DeviceInfo: undefined;
  Models: undefined;
  McpServers: undefined;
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
        <Stack.Screen
          name="ApiKeys"
          component={ApiKeysScreen}
          options={{ title: 'API Keys' }}
        />
        <Stack.Screen
          name="DeviceInfo"
          component={DeviceInfoScreen}
          options={{ title: 'Device Info' }}
        />
        <Stack.Screen
          name="Models"
          component={ModelsScreen}
          options={{ title: 'Models' }}
        />
        <Stack.Screen
          name="McpServers"
          component={McpServersScreen}
          options={{ title: 'MCP Servers' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
