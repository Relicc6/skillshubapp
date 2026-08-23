import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { format } from 'date-fns';
import { supabase } from '../../lib/supabase';
import { Task, TaskStatus } from '../../types';

// ─────────────────────────────────────────────────────────────────────────────
// Tasks Screen — shows the team's shared to-do list.
//
// Key features:
//  • Real-time updates: when anyone adds/edits/deletes a task, the list
//    updates automatically on everyone's device (no refresh needed).
//  • Tap the checkbox on any task to instantly mark it complete/incomplete.
//  • Tap a task card to open the edit form.
//  • Tap the blue "+" button in the bottom-right to create a new task.
// ─────────────────────────────────────────────────────────────────────────────

const STATUS_FILTERS: Array<'all' | TaskStatus> = [
  'all',
  'pending',
  'in_progress',
  'completed',
];

const FILTER_LABELS: Record<string, string> = {
  all: 'All',
  pending: 'Pending',
  in_progress: 'In Progress',
  completed: 'Done',
};

export default function TasksScreen() {
  const navigation = useNavigation<any>();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | TaskStatus>('all');

  const fetchTasks = useCallback(async () => {
    const { data, error } = await supabase
      .from('tasks')
      .select(
        `
        *,
        assignee:profiles!tasks_assigned_to_fkey(id, full_name, email),
        creator:profiles!tasks_created_by_fkey(id, full_name, email)
      `
      )
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error loading tasks:', error.message);
    } else {
      setTasks((data as Task[]) ?? []);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    fetchTasks();

    // ── Real-time subscription ──────────────────────────────────────────────
    // Supabase "listens" to the tasks table. Any INSERT, UPDATE, or DELETE
    // on that table — from any team member — triggers this callback, which
    // refreshes our local list. This is how everyone sees changes instantly.
    const channel = supabase
      .channel('tasks-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks' },
        () => fetchTasks()
      )
      .subscribe();

    // When this screen unmounts (e.g. user switches tabs), stop listening
    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchTasks]);

  async function toggleComplete(task: Task) {
    const newStatus: TaskStatus =
      task.status === 'completed' ? 'pending' : 'completed';

    await supabase
      .from('tasks')
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq('id', task.id);
    // Real-time will refresh the list automatically
  }

  // Filter the tasks list based on the selected tab
  const filteredTasks =
    activeFilter === 'all'
      ? tasks
      : tasks.filter((t) => t.status === activeFilter);

  function getPriorityColor(priority: string) {
    const map: Record<string, string> = {
      high: '#EF4444',
      medium: '#F59E0B',
      low: '#10B981',
    };
    return map[priority] ?? '#64748B';
  }

  function getStatusColor(status: string) {
    const map: Record<string, string> = {
      completed: '#10B981',
      in_progress: '#2563EB',
      pending: '#64748B',
    };
    return map[status] ?? '#64748B';
  }

  function renderTask({ item }: { item: Task }) {
    const done = item.status === 'completed';
    const priorityColor = getPriorityColor(item.priority);
    const statusColor = getStatusColor(item.status);

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => navigation.navigate('CreateTask', { task: item })}
        activeOpacity={0.85}
      >
        {/* ── Row 1: checkbox + title + priority badge ── */}
        <View style={styles.cardRow}>
          {/* Tapping the checkbox toggles the task's completed state */}
          <TouchableOpacity
            style={[styles.checkbox, done && styles.checkboxDone]}
            onPress={() => toggleComplete(item)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            {done && <Text style={styles.checkmark}>✓</Text>}
          </TouchableOpacity>

          <View style={styles.titleBlock}>
            <Text
              style={[styles.taskTitle, done && styles.taskTitleDone]}
              numberOfLines={2}
            >
              {item.title}
            </Text>
            {item.description ? (
              <Text style={styles.taskDesc} numberOfLines={1}>
                {item.description}
              </Text>
            ) : null}
          </View>

          <View
            style={[
              styles.badge,
              { backgroundColor: priorityColor + '18' },
            ]}
          >
            <Text style={[styles.badgeText, { color: priorityColor }]}>
              {item.priority}
            </Text>
          </View>
        </View>

        {/* ── Row 2: status + assignee + due date ── */}
        <View style={styles.metaRow}>
          <View
            style={[styles.badge, { backgroundColor: statusColor + '18' }]}
          >
            <Text style={[styles.badgeText, { color: statusColor }]}>
              {FILTER_LABELS[item.status] ?? item.status}
            </Text>
          </View>

          {item.assignee ? (
            <Text style={styles.metaText} numberOfLines={1}>
              → {item.assignee.full_name ?? item.assignee.email}
            </Text>
          ) : (
            <Text style={[styles.metaText, { color: '#CBD5E1' }]}>
              Unassigned
            </Text>
          )}

          {item.due_date ? (
            <Text style={styles.dueDateText}>
              {format(new Date(item.due_date), 'MMM d')}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* ── Status filter tabs ── */}
      <View style={styles.filterRow}>
        {STATUS_FILTERS.map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.filterTab, activeFilter === f && styles.filterTabActive]}
            onPress={() => setActiveFilter(f)}
          >
            <Text
              style={[
                styles.filterTabText,
                activeFilter === f && styles.filterTabTextActive,
              ]}
            >
              {FILTER_LABELS[f]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* ── Task list ── */}
      <FlatList
        data={filteredTasks}
        keyExtractor={(item) => item.id}
        renderItem={renderTask}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchTasks();
            }}
            colors={['#2563EB']}
            tintColor="#2563EB"
          />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>📋</Text>
            <Text style={styles.emptyTitle}>No tasks here</Text>
            <Text style={styles.emptySubtitle}>
              Tap the + button to create the first task
            </Text>
          </View>
        }
      />

      {/* ── Floating "Add Task" button ── */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('CreateTask', {})}
        activeOpacity={0.85}
      >
        <Text style={styles.fabIcon}>+</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  // Filter tabs
  filterRow: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 6,
  },
  filterTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  filterTabActive: {
    backgroundColor: '#2563EB',
  },
  filterTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  filterTabTextActive: {
    color: '#fff',
  },

  // List
  listContent: { padding: 16, paddingBottom: 100 },

  // Task card
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1.5,
    borderColor: '#64748B',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  cardRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#64748B',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  checkboxDone: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  checkmark: { color: '#fff', fontSize: 15, fontWeight: '700' },
  titleBlock: { flex: 1 },
  taskTitle: { fontSize: 15, fontWeight: '600', color: '#1E293B' },
  taskTitleDone: {
    textDecorationLine: 'line-through',
    color: '#94A3B8',
  },
  taskDesc: { fontSize: 13, color: '#64748B', marginTop: 2 },

  // Badges
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
    flexShrink: 0,
  },
  badgeText: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },

  // Meta row (below the title)
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 8,
    flexWrap: 'wrap',
  },
  metaText: { fontSize: 12, color: '#64748B', flex: 1 },
  dueDateText: { fontSize: 12, color: '#64748B' },

  // Empty state
  empty: { alignItems: 'center', paddingTop: 80 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: '#64748B' },
  emptySubtitle: {
    fontSize: 14,
    color: '#94A3B8',
    marginTop: 6,
    textAlign: 'center',
    paddingHorizontal: 40,
  },

  // FAB
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 10,
  },
  fabIcon: { color: '#fff', fontSize: 30, lineHeight: 34, fontWeight: '300' },
});
