import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { format } from 'date-fns';
import { supabase } from '../../lib/supabase';
import { notifyAllTeamMembers } from '../../lib/notifications';
import { useAuth } from '../../contexts/AuthContext';
import { Profile, Task, TaskPriority, TaskStatus } from '../../types';

// ─────────────────────────────────────────────────────────────────────────────
// Create / Edit Task Screen
//
// This single screen handles BOTH creating a new task and editing an existing
// one. If the route includes a `task` param, we're in edit mode.
// ─────────────────────────────────────────────────────────────────────────────

const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high'];
const STATUSES: TaskStatus[] = ['pending', 'in_progress', 'completed'];

const STATUS_LABELS: Record<TaskStatus, string> = {
  pending: 'Pending',
  in_progress: 'In Progress',
  completed: 'Completed',
};

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  low: '#10B981',
  medium: '#F59E0B',
  high: '#EF4444',
};

export default function CreateTaskScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { user } = useAuth();

  // If a task was passed in the route params, we're editing — otherwise creating
  const existingTask: Task | undefined = route.params?.task;
  const isEditing = !!existingTask;

  // ── Form state ──────────────────────────────────────────────────────────────
  const [title, setTitle] = useState(existingTask?.title ?? '');
  const [description, setDescription] = useState(existingTask?.description ?? '');
  const [priority, setPriority] = useState<TaskPriority>(existingTask?.priority ?? 'medium');
  const [status, setStatus] = useState<TaskStatus>(existingTask?.status ?? 'pending');
  const [assignedTo, setAssignedTo] = useState<string | null>(existingTask?.assigned_to ?? null);
  const [dueDate, setDueDate] = useState<Date | null>(
    existingTask?.due_date ? new Date(existingTask.due_date) : null
  );

  // ── Supporting data ─────────────────────────────────────────────────────────
  const [teamMembers, setTeamMembers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // ── UI state for pickers / modals ───────────────────────────────────────────
  const [showAssigneePicker, setShowAssigneePicker] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Load all team members so we can pick who to assign the task to
  useEffect(() => {
    async function fetchTeamMembers() {
      const { data } = await supabase
        .from('profiles')
        .select('id, email, full_name, expo_push_token, created_at')
        .order('full_name', { ascending: true });

      setTeamMembers((data as Profile[]) ?? []);
    }
    fetchTeamMembers();
  }, []);

  const selectedAssignee = teamMembers.find((m) => m.id === assignedTo);

  async function handleSave() {
    if (!title.trim()) {
      setErrorMsg('Please enter a task title.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      priority,
      status,
      assigned_to: assignedTo,
      due_date: dueDate ? dueDate.toISOString() : null,
      updated_at: new Date().toISOString(),
    };

    let saveError: string | null = null;

    if (isEditing && existingTask) {
      // UPDATE existing task
      const { error } = await supabase
        .from('tasks')
        .update(payload)
        .eq('id', existingTask.id);

      saveError = error?.message ?? null;

      if (!saveError) {
        // Notify team that a task was updated
        await notifyAllTeamMembers(
          'Task Updated',
          `"${title.trim()}" was updated`
        );
      }
    } else {
      // INSERT new task
      const { error } = await supabase.from('tasks').insert({
        ...payload,
        created_by: user?.id,
      });

      saveError = error?.message ?? null;

      if (!saveError) {
        // Notify team that a new task was created
        await notifyAllTeamMembers(
          'New Task Created',
          `"${title.trim()}" has been added to the team task list`
        );
      }
    }

    setLoading(false);

    if (saveError) {
      setErrorMsg(saveError);
    } else {
      navigation.goBack();
    }
  }

  async function handleDelete() {
    if (!existingTask) return;

    Alert.alert(
      'Delete Task',
      `Are you sure you want to delete "${existingTask.title}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await supabase.from('tasks').delete().eq('id', existingTask.id);
            navigation.goBack();
          },
        },
      ]
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {errorMsg ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        ) : null}

        {/* ── Title ── */}
        <Text style={styles.label}>Task Title *</Text>
        <TextInput
          style={styles.input}
          placeholder="What needs to be done?"
          placeholderTextColor="#94A3B8"
          value={title}
          onChangeText={setTitle}
          returnKeyType="next"
        />

        {/* ── Description ── */}
        <Text style={styles.label}>Description (optional)</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          placeholder="Add more details…"
          placeholderTextColor="#94A3B8"
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />

        {/* ── Priority ── */}
        <Text style={styles.label}>Priority</Text>
        <View style={styles.segmentRow}>
          {PRIORITIES.map((p) => (
            <TouchableOpacity
              key={p}
              style={[
                styles.segmentBtn,
                priority === p && {
                  backgroundColor: PRIORITY_COLORS[p],
                  borderColor: PRIORITY_COLORS[p],
                },
              ]}
              onPress={() => setPriority(p)}
            >
              <Text
                style={[
                  styles.segmentText,
                  priority === p && styles.segmentTextActive,
                ]}
              >
                {p.charAt(0).toUpperCase() + p.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Status ── */}
        <Text style={styles.label}>Status</Text>
        <View style={styles.segmentRow}>
          {STATUSES.map((s) => (
            <TouchableOpacity
              key={s}
              style={[
                styles.segmentBtn,
                status === s && styles.segmentBtnActive,
              ]}
              onPress={() => setStatus(s)}
            >
              <Text
                style={[
                  styles.segmentText,
                  status === s && styles.segmentTextActive,
                ]}
              >
                {STATUS_LABELS[s]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Assign to ── */}
        <Text style={styles.label}>Assign To</Text>
        <TouchableOpacity
          style={styles.pickerButton}
          onPress={() => setShowAssigneePicker(true)}
        >
          <Text style={styles.pickerButtonText}>
            {selectedAssignee
              ? selectedAssignee.full_name ?? selectedAssignee.email
              : 'Tap to assign a team member'}
          </Text>
          <Text style={styles.pickerChevron}>›</Text>
        </TouchableOpacity>

        {/* ── Due Date ── */}
        <Text style={styles.label}>Due Date (optional)</Text>
        <TouchableOpacity
          style={styles.pickerButton}
          onPress={() => setShowDatePicker(true)}
        >
          <Text style={styles.pickerButtonText}>
            {dueDate ? format(dueDate, 'MMMM d, yyyy') : 'Tap to set a due date'}
          </Text>
          {dueDate ? (
            <TouchableOpacity
              onPress={() => setDueDate(null)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={{ color: '#EF4444', fontSize: 18 }}>✕</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.pickerChevron}>›</Text>
          )}
        </TouchableOpacity>

        {/* Date picker — on Android this appears as a dialog; on iOS inline */}
        {showDatePicker && (
          <View>
            <DateTimePicker
              value={dueDate ?? new Date()}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              minimumDate={new Date()}
              onChange={(_event, date) => {
                if (Platform.OS === 'android') setShowDatePicker(false);
                if (date) setDueDate(date);
              }}
            />
            {Platform.OS === 'ios' && (
              <TouchableOpacity
                style={styles.doneButton}
                onPress={() => setShowDatePicker(false)}
              >
                <Text style={styles.doneButtonText}>Done</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* ── Save button ── */}
        <TouchableOpacity
          style={[styles.saveButton, loading && styles.saveButtonDisabled]}
          onPress={handleSave}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveButtonText}>
              {isEditing ? 'Save Changes' : 'Create Task'}
            </Text>
          )}
        </TouchableOpacity>

        {/* ── Delete button (edit mode only) ── */}
        {isEditing && (
          <TouchableOpacity
            style={styles.deleteButton}
            onPress={handleDelete}
            activeOpacity={0.8}
          >
            <Text style={styles.deleteButtonText}>Delete Task</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {/* ── Assignee picker modal ── */}
      <Modal
        visible={showAssigneePicker}
        animationType="slide"
        transparent
        onRequestClose={() => setShowAssigneePicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Assign To</Text>
              <TouchableOpacity onPress={() => setShowAssigneePicker(false)}>
                <Text style={styles.modalClose}>Done</Text>
              </TouchableOpacity>
            </View>

            {/* "No one" option */}
            <TouchableOpacity
              style={[
                styles.memberRow,
                !assignedTo && styles.memberRowSelected,
              ]}
              onPress={() => {
                setAssignedTo(null);
                setShowAssigneePicker(false);
              }}
            >
              <Text style={styles.memberAvatar}>—</Text>
              <Text style={styles.memberName}>Unassigned</Text>
              {!assignedTo && <Text style={styles.memberCheck}>✓</Text>}
            </TouchableOpacity>

            {teamMembers.map((member) => (
              <TouchableOpacity
                key={member.id}
                style={[
                  styles.memberRow,
                  assignedTo === member.id && styles.memberRowSelected,
                ]}
                onPress={() => {
                  setAssignedTo(member.id);
                  setShowAssigneePicker(false);
                }}
              >
                <View style={styles.memberAvatar}>
                  <Text style={styles.memberAvatarText}>
                    {(member.full_name ?? member.email ?? '?')
                      .charAt(0)
                      .toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName}>
                    {member.full_name ?? '(no name)'}
                  </Text>
                  <Text style={styles.memberEmail}>{member.email}</Text>
                </View>
                {assignedTo === member.id && (
                  <Text style={styles.memberCheck}>✓</Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 20, paddingBottom: 40 },

  errorBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: '#EF4444',
  },
  errorText: { color: '#DC2626', fontSize: 14 },

  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 6,
    marginTop: 16,
  },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#94A3B8',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#1E293B',
  },
  textArea: { minHeight: 80, paddingTop: 12 },

  // Segment button group (priority / status)
  segmentRow: { flexDirection: 'row', gap: 8 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  segmentBtnActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  segmentText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  segmentTextActive: { color: '#fff' },

  // Picker button (looks like a select/dropdown)
  pickerButton: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#94A3B8',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerButtonText: { fontSize: 15, color: '#1E293B', flex: 1 },
  pickerChevron: { fontSize: 20, color: '#94A3B8', marginLeft: 8 },

  // iOS date picker "Done" button
  doneButton: {
    alignSelf: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 4,
  },
  doneButtonText: { color: '#2563EB', fontSize: 16, fontWeight: '600' },

  // Save button
  saveButton: {
    backgroundColor: '#2563EB',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 32,
  },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  // Delete button
  deleteButton: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
    borderWidth: 1.5,
    borderColor: '#EF4444',
  },
  deleteButtonText: { color: '#EF4444', fontSize: 16, fontWeight: '600' },

  // Assignee modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 40,
    maxHeight: '75%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#1E293B' },
  modalClose: { fontSize: 16, color: '#2563EB', fontWeight: '600' },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 12,
  },
  memberRowSelected: { backgroundColor: '#EFF6FF' },
  memberAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  memberAvatarText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  memberName: { fontSize: 15, fontWeight: '600', color: '#1E293B' },
  memberEmail: { fontSize: 13, color: '#64748B' },
  memberCheck: { fontSize: 18, color: '#2563EB', fontWeight: '700' },
});
