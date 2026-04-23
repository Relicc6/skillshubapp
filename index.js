// This MUST be the very first import so that Supabase's URL parsing works
// correctly in React Native (which doesn't have a built-in URL class).
import 'react-native-url-polyfill/auto';

import { registerRootComponent } from 'expo';
import App from './App';

// registerRootComponent tells Expo which component is the root of your app.
// It also ensures that the native parts of Expo are properly initialized.
registerRootComponent(App);
