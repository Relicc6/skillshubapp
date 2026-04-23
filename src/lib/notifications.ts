import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

// ─────────────────────────────────────────────────────────────────────────────
// Push Notification Helpers
//
// Push notifications require a PHYSICAL device — they do not work in
// simulators or emulators. If you're testing on a simulator, the app will
// still work; notifications just won't appear.
// ─────────────────────────────────────────────────────────────────────────────

// Tell the app how to display a notification when it is already open (foreground).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/**
 * Asks the user for permission to send push notifications, then returns
 * a unique "push token" string that identifies this device.
 * Returns null if the user denies permission or if we're on a simulator.
 */
export async function registerForPushNotifications(): Promise<string | null> {
  if (!Device.isDevice) {
    // Simulators can't receive push notifications
    return null;
  }

  // Check current permission status
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  // Ask if not already granted
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.log('Push notification permission was denied by the user.');
    return null;
  }

  // Android requires a "notification channel" to be set up
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Team Notifications',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#2563EB',
    });
  }

  // This token uniquely identifies this device with Expo's push service
  const tokenData = await Notifications.getExpoPushTokenAsync();
  return tokenData.data;
}

/**
 * Saves this device's push token to the user's row in the `profiles` table.
 * We need to store it there so that other team members can send us notifications.
 */
export async function savePushToken(userId: string, token: string): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ expo_push_token: token })
    .eq('id', userId);

  if (error) {
    console.error('Failed to save push token:', error.message);
  }
}

/**
 * Sends a push notification to ALL team members who have a push token saved.
 * This uses Expo's free push notification service — no server required!
 *
 * @param title  - Bold heading shown on the notification
 * @param body   - The notification message text
 */
export async function notifyAllTeamMembers(title: string, body: string): Promise<void> {
  // Fetch every team member's stored push token
  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('expo_push_token')
    .not('expo_push_token', 'is', null);

  if (error || !profiles) {
    console.error('Could not fetch push tokens:', error?.message);
    return;
  }

  // Filter out any null/empty tokens
  const tokens = profiles
    .map((p) => p.expo_push_token as string)
    .filter(Boolean);

  if (tokens.length === 0) return;

  // Send all notifications in a single batch request to Expo's API.
  // Expo handles delivery to both iOS (APNs) and Android (FCM) for us.
  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        tokens.map((token) => ({
          to: token,
          title,
          body,
          sound: 'default',
          priority: 'high',
        }))
      ),
    });
  } catch (err) {
    console.error('Failed to send push notifications:', err);
  }
}
