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
import { format, isFuture, isPast } from 'date-fns';
import { supabase } from '../../lib/supabase';
import { Meeting } from '../../types';

// ─────────────────────────────────────────────────────────────────────────────
// Meetings Screen — shows all upcoming and past team meetings.
//
// Like the Tasks screen, this uses a real-time subscription so new meetings
// appear instantly on everyone's device when they're scheduled.
// ─────────────────────────────────────────────────────────────────────────────

export default function MeetingsScreen() {
  const navigation = useNavigation<any>();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showPast, setShowPast] = useState(false);

  const fetchMeetings = useCallback(async () => {
    const { data, error } = await supabase
      .from('meetings')
      .select(
        `
        *,
        creator:profiles!meetings_created_by_fkey(id, full_name, email),
        meeting_attendees(user_id)
      `
      )
      .order('start_time', { ascending: true });

    if (error) {
      console.error('Error loading meetings:', error.message);
    } else {
      setMeetings((data as Meeting[]) ?? []);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    fetchMeetings();

    // Real-time: update the list whenever anyone adds or changes a meeting
    const channel = supabase
      .channel('meetings-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'meetings' },
        () => fetchMeetings()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'meeting_attendees' },
        () => fetchMeetings()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchMeetings]);

  // Split into upcoming and past
  const upcomingMeetings = meetings.filter((m) =>
    isFuture(new Date(m.start_time))
  );
  const pastMeetings = meetings.filter((m) =>
    isPast(new Date(m.end_time ?? m.start_time))
  );

  const displayedMeetings = showPast
    ? [...upcomingMeetings, ...pastMeetings]
    : upcomingMeetings;

  function renderMeeting({ item }: { item: Meeting }) {
    const start = new Date(item.start_time);
    const end = new Date(item.end_time);
    const past = isPast(end);
    const attendeeCount = item.meeting_attendees?.length ?? 0;

    return (
      <View style={[styles.card, past && styles.cardPast]}>
        {/* ── Date column ── */}
        <View style={[styles.dateBlock, past && styles.dateBlockPast]}>
          <Text style={styles.dateMonth}>{format(start, 'MMM')}</Text>
          <Text style={styles.dateDay}>{format(start, 'd')}</Text>
        </View>

        {/* ── Meeting details ── */}
        <View style={styles.details}>
          <Text style={[styles.meetingTitle, past && styles.pastText]} numberOfLines={2}>
            {item.title}
          </Text>

          <Text style={styles.timeText}>
            {format(start, 'h:mm a')} – {format(end, 'h:mm a')}
          </Text>

          {item.location ? (
            <Text style={styles.locationText} numberOfLines={1}>
              📍 {item.location}
            </Text>
          ) : null}

          <View style={styles.metaRow}>
            {item.creator ? (
              <Text style={styles.creatorText}>
                By {item.creator.full_name ?? item.creator.email}
              </Text>
            ) : null}
            <View style={styles.attendeeBadge}>
              <Text style={styles.attendeeText}>
                👥 {attendeeCount} attendee{attendeeCount !== 1 ? 's' : ''}
              </Text>
            </View>
          </View>

          {item.description ? (
            <Text style={styles.descText} numberOfLines={2}>
              {item.description}
            </Text>
          ) : null}
        </View>

        {past && (
          <View style={styles.pastBadge}>
            <Text style={styles.pastBadgeText}>Past</Text>
          </View>
        )}
      </View>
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
      {/* ── Toggle to show/hide past meetings ── */}
      <TouchableOpacity
        style={styles.toggleRow}
        onPress={() => setShowPast((v) => !v)}
      >
        <Text style={styles.toggleText}>
          {showPast ? '▲ Hide past meetings' : '▼ Show past meetings'}
        </Text>
        {pastMeetings.length > 0 && (
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>{pastMeetings.length}</Text>
          </View>
        )}
      </TouchableOpacity>

      <FlatList
        data={displayedMeetings}
        keyExtractor={(item) => item.id}
        renderItem={renderMeeting}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchMeetings();
            }}
            colors={['#2563EB']}
            tintColor="#2563EB"
          />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>📅</Text>
            <Text style={styles.emptyTitle}>No upcoming meetings</Text>
            <Text style={styles.emptySubtitle}>
              Tap the + button to schedule a meeting
            </Text>
          </View>
        }
      />

      {/* ── Floating "Add Meeting" button ── */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('CreateMeeting')}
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

  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#94A3B8',
    gap: 8,
  },
  toggleText: { fontSize: 13, color: '#2563EB', fontWeight: '600' },
  countBadge: {
    backgroundColor: '#E0E7FF',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  countBadgeText: { fontSize: 12, color: '#2563EB', fontWeight: '700' },

  listContent: { padding: 16, paddingBottom: 100 },

  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: '#64748B',
    flexDirection: 'row',
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  cardPast: { opacity: 0.7 },

  // Date block on the left
  dateBlock: {
    width: 50,
    backgroundColor: '#2563EB',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 8,
    flexShrink: 0,
  },
  dateBlockPast: { backgroundColor: '#94A3B8' },
  dateMonth: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontWeight: '600', textTransform: 'uppercase' },
  dateDay: { color: '#fff', fontSize: 24, fontWeight: '700', lineHeight: 28 },

  // Meeting info on the right
  details: { flex: 1 },
  meetingTitle: { fontSize: 15, fontWeight: '700', color: '#1E293B', marginBottom: 4 },
  pastText: { color: '#64748B' },
  timeText: { fontSize: 13, color: '#2563EB', fontWeight: '600', marginBottom: 3 },
  locationText: { fontSize: 13, color: '#64748B', marginBottom: 4 },
  descText: { fontSize: 13, color: '#64748B', marginTop: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  creatorText: { fontSize: 12, color: '#94A3B8', flex: 1 },
  attendeeBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  attendeeText: { fontSize: 12, color: '#64748B', fontWeight: '500' },

  pastBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  pastBadgeText: { fontSize: 11, color: '#94A3B8', fontWeight: '600' },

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
