import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { useAuth } from '../contexts/AuthContext';
import { RootStackParamList, TasksStackParamList, MeetingsStackParamList } from '../types';

// Auth screens
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';

// Main app screens
import TasksScreen from '../screens/tasks/TasksScreen';
import CreateTaskScreen from '../screens/tasks/CreateTaskScreen';
import MeetingsScreen from '../screens/meetings/MeetingsScreen';
import CreateMeetingScreen from '../screens/meetings/CreateMeetingScreen';
import ProfileScreen from '../screens/ProfileScreen';

// ─────────────────────────────────────────────────────────────────────────────
// We create separate navigator instances for different parts of the app.
// This keeps the code organized and allows nested navigation.
// ─────────────────────────────────────────────────────────────────────────────

const RootStack = createNativeStackNavigator<RootStackParamList>();
const MainTab = createBottomTabNavigator();
const TaskStack = createNativeStackNavigator<TasksStackParamList>();
const MeetingStack = createNativeStackNavigator<MeetingsStackParamList>();

const HEADER_STYLE = {
  headerStyle: { backgroundColor: '#2563EB' },
  headerTintColor: '#FFFFFF',
  headerTitleStyle: { fontWeight: '700' as const },
};

// ── Tab icon using emoji (simple, no extra icon library needed) ───────────────
function TabIcon({ emoji, color }: { emoji: string; color: string }) {
  return (
    <Text style={{ fontSize: 22, color, lineHeight: 28 }}>{emoji}</Text>
  );
}

// ── Tasks stack: list screen + create/edit screen ────────────────────────────
function TasksStackNavigator() {
  return (
    <TaskStack.Navigator screenOptions={HEADER_STYLE}>
      <TaskStack.Screen
        name="TasksList"
        component={TasksScreen}
        options={{ title: 'Team Tasks' }}
      />
      <TaskStack.Screen
        name="CreateTask"
        component={CreateTaskScreen}
        options={({ route }) => ({
          title: (route.params as any)?.task ? 'Edit Task' : 'New Task',
        })}
      />
    </TaskStack.Navigator>
  );
}

// ── Meetings stack: list screen + create screen ───────────────────────────────
function MeetingsStackNavigator() {
  return (
    <MeetingStack.Navigator screenOptions={HEADER_STYLE}>
      <MeetingStack.Screen
        name="MeetingsList"
        component={MeetingsScreen}
        options={{ title: 'Meetings' }}
      />
      <MeetingStack.Screen
        name="CreateMeeting"
        component={CreateMeetingScreen}
        options={{ title: 'New Meeting' }}
      />
    </MeetingStack.Navigator>
  );
}

// ── Bottom tab navigator shown when user is logged in ────────────────────────
function MainTabNavigator() {
  return (
    <MainTab.Navigator
      screenOptions={{
        tabBarActiveTintColor: '#2563EB',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarStyle: {
          borderTopColor: '#E2E8F0',
          paddingBottom: 4,
        },
        ...HEADER_STYLE,
      }}
    >
      <MainTab.Screen
        name="TasksTab"
        component={TasksStackNavigator}
        options={{
          headerShown: false,
          tabBarLabel: 'Tasks',
          tabBarIcon: ({ color }) => <TabIcon emoji="✅" color={color} />,
        }}
      />
      <MainTab.Screen
        name="MeetingsTab"
        component={MeetingsStackNavigator}
        options={{
          headerShown: false,
          tabBarLabel: 'Meetings',
          tabBarIcon: ({ color }) => <TabIcon emoji="📅" color={color} />,
        }}
      />
      <MainTab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'My Profile',
          tabBarLabel: 'Profile',
          tabBarIcon: ({ color }) => <TabIcon emoji="👤" color={color} />,
        }}
      />
    </MainTab.Navigator>
  );
}

// ── Root navigator: switches between auth screens and the main app ────────────
export default function AppNavigator() {
  const { session, loading } = useAuth();

  // Show a spinner while we check if the user is already logged in
  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8FAFC' }}>
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <RootStack.Navigator screenOptions={{ headerShown: false }}>
        {session ? (
          // ✅ Logged in → show the main app with tabs
          <RootStack.Screen name="Main" component={MainTabNavigator} />
        ) : (
          // 🔒 Not logged in → show login/register screens
          <>
            <RootStack.Screen name="Login" component={LoginScreen} />
            <RootStack.Screen name="Register" component={RegisterScreen} />
          </>
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  );
}
