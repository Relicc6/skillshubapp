import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// ─────────────────────────────────────────────────────────────────────────────
// IMPORTANT: Before running the app, copy .env.example to .env and fill in
// your Supabase project URL and anon key from:
//   Supabase Dashboard → Your Project → Settings → API
// ─────────────────────────────────────────────────────────────────────────────
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.warn(
    '⚠️  Supabase credentials not found. Copy .env.example to .env and add your keys.'
  );
}

// createClient sets up everything we need to talk to Supabase:
// database queries, authentication, and real-time subscriptions.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    // AsyncStorage saves the user's login session to the device so they
    // don't have to log in again every time they open the app.
    storage: AsyncStorage,
    autoRefreshToken: true,   // Keep the session alive automatically
    persistSession: true,     // Remember the session between app restarts
    detectSessionInUrl: false, // Not needed for mobile apps
  },
});
