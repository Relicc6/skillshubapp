// ─────────────────────────────────────────────────────────────────────────────
// Shared TypeScript types used across the entire app.
// TypeScript lets us catch mistakes at build time instead of at runtime.
// ─────────────────────────────────────────────────────────────────────────────

/** One row from the `profiles` table — one profile per user account. */
export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  expo_push_token: string | null;
  created_at: string;
}

/** The three possible states a task can be in. */
export type TaskStatus = 'pending' | 'in_progress' | 'completed';

/** How urgent a task is. */
export type TaskPriority = 'low' | 'medium' | 'high';

/** One row from the `tasks` table, optionally with joined profile data. */
export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assigned_to: string | null;   // UUID of the team member this task is assigned to
  created_by: string | null;    // UUID of the team member who created the task
  due_date: string | null;      // ISO timestamp string, e.g. "2024-12-25T09:00:00Z"
  created_at: string;
  updated_at: string;
  // These come from JOIN queries (not always present)
  assignee?: Profile;
  creator?: Profile;
}

/** One row from the `meetings` table, optionally with joined data. */
export interface Meeting {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  start_time: string;   // ISO timestamp
  end_time: string;     // ISO timestamp
  created_by: string | null;
  created_at: string;
  updated_at: string;
  // These come from JOIN queries (not always present)
  creator?: Profile;
  meeting_attendees?: Array<{ user_id: string; profiles: Profile }>;
}

// ─── Navigation type helpers ──────────────────────────────────────────────────
// These tell React Navigation what parameters each screen can receive.

export type RootStackParamList = {
  Login: undefined;
  Register: undefined;
  Main: undefined;
};

export type TasksStackParamList = {
  TasksList: undefined;
  CreateTask: { task?: Task };
};

export type MeetingsStackParamList = {
  MeetingsList: undefined;
  CreateMeeting: undefined;
};
