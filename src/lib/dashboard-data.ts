import type { SupabaseClient } from '@supabase/supabase-js';

export interface BookingRow {
  id: string; patient_id: string; nurse_id: string; agency_id: string | null; case_id: string | null; status: string;
  start_date: string; end_date: string; shift: string; rate_usd: number | null; rate_unit: string; total_usd: number | null;
  note: string | null; created_at: string;
}
export interface BookingBundle {
  rows: BookingRow[];
  nurses: Map<string, { name: string; recipientId: string | null; avatar: string | null }>;
  patients: Map<string, string>;
  shifts: Map<string, { id: string; starts_at: string; ends_at: string; status: string }[]>;
  reviewed: Set<string>;
}

/** All bookings visible to the signed-in user (RLS decides which), with the names/shifts/reviews needed to render them. */
export async function loadBookings(supabase: SupabaseClient<any, any, any>, userId: string): Promise<BookingBundle> {
  const { data } = await supabase.from('bookings').select('*').order('start_date', { ascending: false }).limit(100);
  const rows = (data ?? []) as BookingRow[];
  const ids = rows.map((r) => r.id);
  const nurseIds = Array.from(new Set(rows.map((r) => r.nurse_id)));
  const patientIds = Array.from(new Set(rows.map((r) => r.patient_id).filter((p) => p !== userId)));

  const [nurseRes, patientRes, shiftRes, reviewRes] = await Promise.all([
    nurseIds.length ? supabase.from('nurse_profiles').select('id, display_name, user_id, agency_id, avatar_url').in('id', nurseIds) : Promise.resolve({ data: [] as any[] }),
    patientIds.length ? supabase.from('contacts').select('id, display_name').in('id', patientIds) : Promise.resolve({ data: [] as any[] }),
    ids.length ? supabase.from('shifts').select('id, booking_id, starts_at, ends_at, status').in('booking_id', ids).order('starts_at') : Promise.resolve({ data: [] as any[] }),
    ids.length ? supabase.from('reviews').select('booking_id').in('booking_id', ids) : Promise.resolve({ data: [] as any[] }),
  ]);

  const nurses = new Map<string, { name: string; recipientId: string | null; avatar: string | null }>();
  (nurseRes.data ?? []).forEach((n: any) => nurses.set(n.id, { name: n.display_name, recipientId: n.user_id ?? n.agency_id ?? null, avatar: n.avatar_url }));
  const patients = new Map<string, string>((patientRes.data ?? []).map((p: any) => [p.id, p.display_name]));
  const shifts = new Map<string, { id: string; starts_at: string; ends_at: string; status: string }[]>();
  (shiftRes.data ?? []).forEach((s: any) => shifts.set(s.booking_id, [...(shifts.get(s.booking_id) ?? []), s]));
  const reviewed = new Set<string>((reviewRes.data ?? []).map((r: any) => r.booking_id));
  return { rows, nurses, patients, shifts, reviewed };
}
