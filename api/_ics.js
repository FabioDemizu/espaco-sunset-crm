// Leitor de agenda no formato iCal (.ics), como o "endereço secreto" do Google Agenda.
// Devolve eventos com data e hora no horário de Brasília, já com as repetições expandidas.

const TZ = 'America/Sao_Paulo';

/** Junta as linhas dobradas do formato iCal (linha que começa com espaço continua a anterior). */
function unfold(text) {
  return text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function unescape(v) {
  return v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
}

/** "DTSTART;TZID=America/Sao_Paulo:20270123T190000" → { name, params, value } */
function parseLine(line) {
  const i = line.indexOf(':');
  if (i < 0) return null;
  const [name, ...rest] = line.slice(0, i).split(';');
  const params = {};
  for (const p of rest) { const [k, v] = p.split('='); params[k.toUpperCase()] = (v || '').replace(/^"|"$/g, ''); }
  return { name: name.toUpperCase(), params, value: line.slice(i + 1) };
}

/** Partes de data/hora no fuso de Brasília. */
function partsInTz(date, tz = TZ) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const o = {};
  for (const p of f.formatToParts(date)) o[p.type] = p.value;
  return { date: `${o.year}-${o.month}-${o.day}`, time: `${o.hour}:${o.minute}` };
}

/** Valor de data do iCal → { date: 'AAAA-MM-DD', time: 'HH:MM' | '', allDay } no horário de Brasília. */
function parseDate(prop) {
  const v = prop.value.trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const [, Y, Mo, D, h, mi, , z] = m;
  if (prop.params.VALUE === 'DATE' || h === undefined) return { date: `${Y}-${Mo}-${D}`, time: '', allDay: true };
  if (z) return { ...partsInTz(new Date(Date.UTC(+Y, +Mo - 1, +D, +h, +mi))), allDay: false };
  const tz = prop.params.TZID;
  if (tz && tz !== TZ) {
    // Hora local de outro fuso: acha o instante UTC correspondente e converte para Brasília.
    try {
      const guess = Date.UTC(+Y, +Mo - 1, +D, +h, +mi);
      const there = partsInTz(new Date(guess), tz);
      const shown = Date.UTC(+there.date.slice(0, 4), +there.date.slice(5, 7) - 1, +there.date.slice(8, 10), +there.time.slice(0, 2), +there.time.slice(3, 5));
      return { ...partsInTz(new Date(guess - (shown - guess))), allDay: false };
    } catch { /* fuso desconhecido: usa como está */ }
  }
  return { date: `${Y}-${Mo}-${D}`, time: `${h}:${mi}`, allDay: false };
}

const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dayDiff = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/** Datas de início das repetições (RRULE simples: diária, semanal, mensal, anual), dentro da janela. */
function expand(start, rule, exdates, from, to) {
  const r = Object.fromEntries(rule.split(';').map((p) => p.split('=')));
  const freq = r.FREQ;
  const interval = Math.max(1, +(r.INTERVAL || 1));
  const count = r.COUNT ? +r.COUNT : Infinity;
  const until = r.UNTIL ? parseDate({ value: r.UNTIL, params: {} })?.date : null;
  const byDay = r.BYDAY ? r.BYDAY.split(',').map((d) => WEEKDAYS.indexOf(d.slice(-2))).filter((d) => d >= 0) : null;
  const out = [];
  let n = 0;
  const push = (d) => {
    if (until && d > until) return false;
    if (n >= count) return false;
    n++;
    if (d >= from && d <= to && !exdates.has(d)) out.push(d);
    return true;
  };
  const limit = to;
  if (freq === 'DAILY') {
    for (let d = start; d <= limit; d = addDays(d, interval)) if (!push(d)) break;
  } else if (freq === 'WEEKLY') {
    const days = byDay?.length ? byDay : [new Date(`${start}T12:00:00Z`).getUTCDay()];
    const weekStart = addDays(start, -new Date(`${start}T12:00:00Z`).getUTCDay());
    outer: for (let w = weekStart; w <= limit; w = addDays(w, 7 * interval)) {
      for (const wd of [...days].sort()) {
        const d = addDays(w, wd);
        if (d < start) continue;
        if (d > limit || !push(d)) break outer;
      }
    }
  } else if (freq === 'MONTHLY' || freq === 'YEARLY') {
    const [Y, M, D] = start.split('-').map(Number);
    for (let i = 0; ; i++) {
      const months = freq === 'MONTHLY' ? i * interval : i * interval * 12;
      const dt = new Date(Date.UTC(Y, M - 1 + months, D, 12));
      if (dt.getUTCDate() !== D) { if (dt.toISOString().slice(0, 10) > limit) break; continue; } // dia 31 em mês curto: pula
      const d = dt.toISOString().slice(0, 10);
      if (d > limit || !push(d)) break;
    }
  } else {
    push(start);
  }
  return out;
}

/**
 * Lê o texto .ics e devolve os eventos entre "from" e "to" (AAAA-MM-DD).
 * Cada evento: { uid, title, date, endDate, start, end, allDay, location, description }
 */
export function parseIcs(text, from, to) {
  const lines = unfold(text);
  const raw = [];
  let cur = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = { exdates: new Set() }; continue; }
    if (line === 'END:VEVENT') { if (cur) raw.push(cur); cur = null; continue; }
    if (!cur) continue;
    const p = parseLine(line);
    if (!p) continue;
    if (p.name === 'UID') cur.uid = p.value;
    else if (p.name === 'SUMMARY') cur.title = unescape(p.value);
    else if (p.name === 'LOCATION') cur.location = unescape(p.value);
    else if (p.name === 'DESCRIPTION') cur.description = unescape(p.value).slice(0, 2000);
    else if (p.name === 'DTSTART') cur.start = parseDate(p);
    else if (p.name === 'DTEND') cur.end = parseDate(p);
    else if (p.name === 'RRULE') cur.rrule = p.value;
    else if (p.name === 'STATUS') cur.status = p.value;
    else if (p.name === 'RECURRENCE-ID') cur.recurrenceId = parseDate(p);
    else if (p.name === 'EXDATE') for (const v of p.value.split(',')) { const d = parseDate({ ...p, value: v }); if (d) cur.exdates.add(d.date); }
  }

  // Ocorrências alteradas de um evento que se repete (RECURRENCE-ID) substituem a original.
  const overrides = new Map();
  for (const e of raw) if (e.recurrenceId && e.uid) overrides.set(`${e.uid}|${e.recurrenceId.date}`, e);

  const out = [];
  for (const e of raw) {
    if (!e.start || e.status === 'CANCELLED') continue;
    const end = e.end ?? (e.start.allDay ? { ...e.start, date: addDays(e.start.date, 1) } : e.start);
    // No iCal, o fim de evento de dia inteiro é o dia seguinte (exclusivo).
    let span = Math.max(0, dayDiff(e.start.date, end.date) - (e.start.allDay ? 1 : 0));
    // Festa que vira a madrugada (termina antes do meio-dia seguinte) conta só no dia em que começa.
    if (!e.start.allDay && span === 1 && end.time < '12:00') span = 0;
    const make = (date, src) => ({
      uid: `${src.uid || ''}|${date}`,
      title: src.title || '(sem título)',
      date,
      endDate: addDays(date, span),
      start: src.start.time,
      end: end.time,
      allDay: src.start.allDay,
      location: src.location || '',
      description: src.description || '',
    });
    if (e.recurrenceId) { if (e.start.date <= to && addDays(e.start.date, span) >= from) out.push(make(e.start.date, e)); continue; }
    const dates = e.rrule ? expand(e.start.date, e.rrule, e.exdates, addDays(from, -span), to) : [e.start.date];
    for (const d of dates) {
      if (overrides.has(`${e.uid}|${d}`)) continue;
      if (d <= to && addDays(d, span) >= from) out.push(make(d, e));
    }
  }
  return out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

/** Só aceita o endereço iCal do Google Agenda (evita que o servidor busque outros endereços). */
export function isGoogleIcsUrl(u) {
  try {
    const url = new URL(String(u).trim());
    return url.protocol === 'https:' && url.hostname === 'calendar.google.com' && url.pathname.startsWith('/calendar/ical/') && url.pathname.endsWith('.ics');
  } catch { return false; }
}
