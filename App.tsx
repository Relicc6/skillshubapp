import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/contexts/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';

// App.tsx is the root of our application.
// We wrap everything in two "providers":
//   1. SafeAreaProvider — makes sure content avoids the notch/home bar on phones
//   2. AuthProvider   — shares the logged-in user's info with every screen
export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AppNavigator />
        <StatusBar style="light" />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
