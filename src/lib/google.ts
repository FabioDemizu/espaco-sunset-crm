import { supabaseClient } from './auth';
import type { GoogleCalendar, GoogleEvent } from './types';

export const CALENDAR_COLORS = ['#4285F4', '#0B8043', '#8E24AA', '#E67C73', '#F4511E', '#3F51B5', '#616161'];

async function token() {
  if (!supabaseClient) return '';
  const sb = await supabaseClient;
  let { data } = await sb.auth.getSession();
  if (!data.session) data = (await sb.auth.refreshSession()).data as typeof data;
  return data.session?.access_token ?? '';
}

async function call<T>(body: unknown): Promise<T> {
  if (!supabaseClient) throw new Error('A agenda do Google funciona só no sistema publicado (com Supabase).');
  const res = await fetch('/api/calendar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? 'Não foi possível ler a agenda do Google.');
  return json as T;
}

export interface GoogleFeed {
  calendars: Pick<GoogleCalendar, 'id' | 'name' | 'color'>[];
  events: GoogleEvent[];
  errors: { id: string; error: string }[];
}

export const fetchGoogleEvents = (from: string, to: string) => call<GoogleFeed>({ from, to });
export const testGoogleUrl = (url: string) => call<{ count: number; next: GoogleEvent | null }>({ test: url });

/** Endereço secreto iCal do Google Agenda. */
export const isGoogleIcsUrl = (u: string) => /^https:\/\/calendar\.google\.com\/calendar\/ical\/.+\.ics$/.test(u.trim());

/** Lista de agendas (só a Diretoria consegue ler e gravar). */
export async function loadGoogleCalendars(): Promise<GoogleCalendar[]> {
  if (!supabaseClient) return [];
  const sb = await supabaseClient;
  const { data } = await sb.from('settings').select('value').eq('key', 'google_calendars').maybeSingle();
  return Array.isArray(data?.value) ? (data.value as GoogleCalendar[]) : [];
}

export async function saveGoogleCalendars(list: GoogleCalendar[]) {
  if (!supabaseClient) throw new Error('A agenda do Google funciona só no sistema publicado (com Supabase).');
  const sb = await supabaseClient;
  const { error } = await sb.from('settings').upsert({ key: 'google_calendars', value: list, updated_at: new Date().toISOString() });
  if (error) throw new Error(`Não foi possível salvar as agendas: ${error.message}`);
}
