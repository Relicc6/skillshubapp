import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { useNavigation } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { addHours, format } from 'date-fns';
import { supabase } from '../../lib/supabase';
import { notifyAllTeamMembers } from '../../lib/notifications';
import { useAuth } from '../../contexts/AuthContext';
import { Profile } from '../../types';

// ─────────────────────────────────────────────────────────────────────────────
// Create Meeting Screen
//
// Team members fill out a form to schedule a new meeting. Once saved:
//  1. A row is added to the `meetings` table.
//  2. One row per attendee is added to `meeting_attendees`.
//  3. A push notification is sent to all team members.
//  4. The real-time subscription on MeetingsScreen picks up the change
//     and everyone sees the new meeting instantly.
// ─────────────────────────────────────────────────────────────────────────────

type DatePickerTarget = 'start' | 'end';
type DatePickerMode = 'date' | 'time';

export default function CreateMeetingScreen() {
  const navigation = useNavigation<any>();
  const { user } = useAuth();

  // ── Form state ──────────────────────────────────────────────────────────────
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [startTime, setStartTime] = useState<Date>(() => {
    // Default: next full hour
    const d = new Date();
    d.setMinutes(0, 0, 0);
    return addHours(d, 1);
  });
  const [endTime, setEndTime] = useState<Date>(() => {
    const d = new Date();
    d.setMinutes(0, 0, 0);
    return addHours(d, 2);
  });

  // ── Attendees ───────────────────────────────────────────────────────────────
  const [teamMembers, setTeamMembers] = useState<Profile[]>([]);
  const [selectedAttendees, setSelectedAttendees] = useState<Set<string>>(
    new Set()
  );
  const [showAttendeePicker, setShowAttendeePicker] = useState(false);

  // ── Date picker state ───────────────────────────────────────────────────────
  const [pickerTarget, setPickerTarget] = useState<DatePickerTarget>('start');
  const [pickerMode, setPickerMode] = useState<DatePickerMode>('date');
  const [showPicker, setShowPicker] = useState(false);

  // ── UI state ────────────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    async function fetchTeam() {
      const { data } = await supabase
        .from('profiles')
        .select('id, email, full_name, expo_push_token, created_at')
        .order('full_name', { ascending: true });

      const members = (data as Profile[]) ?? [];
      setTeamMembers(members);

      // Pre-select all team members as attendees by default
      setSelectedAttendees(new Set(members.map((m) => m.id)));
    }
    fetchTeam();
  }, []);

  function openDatePicker(target: DatePickerTarget, mode: DatePickerMode) {
    setPickerTarget(target);
    setPickerMode(mode);
    setShowPicker(true);
  }

  function handlePickerChange(_event: any, date: Date | undefined) {
    if (Platform.OS === 'android') {
      setShowPicker(false);
      // On Android, after picking a date, immediately open the time picker
      if (date && pickerMode === 'date') {
        const updated = pickerTarget === 'start'
          ? new Date(startTime)
          : new Date(endTime);
        updated.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
        if (pickerTarget === 'start') setStartTime(updated);
        else setEndTime(updated);
        // Now open the time picker
        setTimeout(() => openDatePicker(pickerTarget, 'time'), 100);
        return;
      }
    }

    if (!date) return;

    if (pickerTarget === 'start') {
      const updated = new Date(startTime);
      if (pickerMode === 'date') {
        updated.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
      } else {
        updated.setHours(date.getHours(), date.getMinutes());
      }
      setStartTime(updated);
      // Auto-adjust end time to be 1 hour after the new start (if end was before)
      if (updated >= endTime) {
        setEndTime(addHours(updated, 1));
      }
    } else {
      const updated = new Date(endTime);
      if (pickerMode === 'date') {
        updated.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
      } else {
        updated.setHours(date.getHours(), date.getMinutes());
      }
      setEndTime(updated);
    }
  }

  function toggleAttendee(userId: string) {
    setSelectedAttendees((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  }

  async function handleSave() {
    if (!title.trim()) {
      setErrorMsg('Please enter a meeting title.');
      return;
    }
    if (endTime <= startTime) {
      setErrorMsg('End time must be after start time.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    // Step 1: Insert the meeting
    const { data: newMeeting, error: meetingError } = await supabase
      .from('meetings')
      .insert({
        title: title.trim(),
        description: description.trim() || null,
        location: location.trim() || null,
        start_time: startTime.toISOString(),
        end_time: endTime.toISOString(),
        created_by: user?.id,
      })
      .select()
      .single();

    if (meetingError || !newMeeting) {
      setLoading(false);
      setErrorMsg(meetingError?.message ?? 'Failed to create meeting.');
      return;
    }

    // Step 2: Insert all selected attendees
    if (selectedAttendees.size > 0) {
      const attendeeRows = Array.from(selectedAttendees).map((userId) => ({
        meeting_id: newMeeting.id,
        user_id: userId,
      }));

      await supabase.from('meeting_attendees').insert(attendeeRows);
    }

    // Step 3: Notify all team members
    await notifyAllTeamMembers(
      'New Meeting Scheduled',
      `${title.trim()} — ${format(startTime, 'EEE, MMM d')} at ${format(startTime, 'h:mm a')}`
    );

    setLoading(false);
    navigation.goBack();
  }

  const attendeeCount = selectedAttendees.size;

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
        <Text style={styles.label}>Meeting Title *</Text>
        <TextInput
          style={styles.input}
          placeholder="Weekly team sync"
          placeholderTextColor="#94A3B8"
          value={title}
          onChangeText={setTitle}
        />

        {/* ── Description ── */}
        <Text style={styles.label}>Description (optional)</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          placeholder="What will you discuss?"
          placeholderTextColor="#94A3B8"
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />

        {/* ── Location ── */}
        <Text style={styles.label}>Location (optional)</Text>
        <TextInput
          style={styles.input}
          placeholder="Conference room B / Zoom link"
          placeholderTextColor="#94A3B8"
          value={location}
          onChangeText={setLocation}
        />

        {/* ── Start Time ── */}
        <Text style={styles.label}>Start Time</Text>
        <View style={styles.dateRow}>
          <TouchableOpacity
            style={[styles.dateButton, { flex: 1.4 }]}
            onPress={() => openDatePicker('start', 'date')}
          >
            <Text style={styles.dateButtonLabel}>Date</Text>
            <Text style={styles.dateButtonValue}>
              {format(startTime, 'EEE, MMM d, yyyy')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.dateButton}
            onPress={() => openDatePicker('start', 'time')}
          >
            <Text style={styles.dateButtonLabel}>Time</Text>
            <Text style={styles.dateButtonValue}>
              {format(startTime, 'h:mm a')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* ── End Time ── */}
        <Text style={styles.label}>End Time</Text>
        <View style={styles.dateRow}>
          <TouchableOpacity
            style={[styles.dateButton, { flex: 1.4 }]}
            onPress={() => openDatePicker('end', 'date')}
          >
            <Text style={styles.dateButtonLabel}>Date</Text>
            <Text style={styles.dateButtonValue}>
              {format(endTime, 'EEE, MMM d, yyyy')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.dateButton}
            onPress={() => openDatePicker('end', 'time')}
          >
            <Text style={styles.dateButtonLabel}>Time</Text>
            <Text style={styles.dateButtonValue}>
              {format(endTime, 'h:mm a')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Date/time picker — shown inline or as dialog depending on platform */}
        {showPicker && (
          <View>
            <DateTimePicker
              value={pickerTarget === 'start' ? startTime : endTime}
              mode={pickerMode}
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={handlePickerChange}
            />
            {Platform.OS === 'ios' && (
              <TouchableOpacity
                style={styles.doneButton}
                onPress={() => setShowPicker(false)}
              >
                <Text style={styles.doneButtonText}>Done</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* ── Attendees ── */}
        <Text style={styles.label}>Attendees</Text>
        <TouchableOpacity
          style={styles.pickerButton}
          onPress={() => setShowAttendeePicker(true)}
        >
          <Text style={styles.pickerButtonText}>
            {attendeeCount === 0
              ? 'No attendees selected'
              : `${attendeeCount} team member${attendeeCount !== 1 ? 's' : ''} selected`}
          </Text>
          <Text style={styles.pickerChevron}>›</Text>
        </TouchableOpacity>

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
            <Text style={styles.saveButtonText}>Schedule Meeting</Text>
          )}
        </TouchableOpacity>
      </ScrollView>

      {/* ── Attendees picker modal ── */}
      <Modal
        visible={showAttendeePicker}
        animationType="slide"
        transparent
        onRequestClose={() => setShowAttendeePicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Attendees</Text>
              <TouchableOpacity onPress={() => setShowAttendeePicker(false)}>
                <Text style={styles.modalClose}>Done</Text>
              </TouchableOpacity>
            </View>

            <ScrollView>
              {teamMembers.map((member) => {
                const selected = selectedAttendees.has(member.id);
                return (
                  <TouchableOpacity
                    key={member.id}
                    style={[
                      styles.memberRow,
                      selected && styles.memberRowSelected,
                    ]}
                    onPress={() => toggleAttendee(member.id)}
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
                    <View
                      style={[
                        styles.checkBox,
                        selected && styles.checkBoxSelected,
                      ]}
                    >
                      {selected && (
                        <Text style={styles.checkBoxTick}>✓</Text>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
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
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#1E293B',
  },
  textArea: { minHeight: 80, paddingTop: 12 },

  // Date picker buttons
  dateRow: { flexDirection: 'row', gap: 10 },
  dateButton: {
    flex: 1,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dateButtonLabel: { fontSize: 11, fontWeight: '600', color: '#94A3B8', marginBottom: 2 },
  dateButtonValue: { fontSize: 14, fontWeight: '600', color: '#1E293B' },

  doneButton: {
    alignSelf: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 4,
  },
  doneButtonText: { color: '#2563EB', fontSize: 16, fontWeight: '600' },

  pickerButton: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerButtonText: { fontSize: 15, color: '#1E293B', flex: 1 },
  pickerChevron: { fontSize: 20, color: '#94A3B8', marginLeft: 8 },

  saveButton: {
    backgroundColor: '#2563EB',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 32,
  },
  saveButtonDisabled: { opacity: 0.6 },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  // Attendee modal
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
    maxHeight: '80%',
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
    flexShrink: 0,
  },
  memberAvatarText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  memberName: { fontSize: 15, fontWeight: '600', color: '#1E293B' },
  memberEmail: { fontSize: 13, color: '#64748B' },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  checkBoxSelected: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  checkBoxTick: { color: '#fff', fontSize: 14, fontWeight: '700' },
});
