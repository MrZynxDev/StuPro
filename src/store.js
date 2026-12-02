import { supabase, hasSupabase } from './supabase.js';
import { computeTimes, PALETTE, todayKey, addDays } from './utils.js';

const LS_ITEMS = 'stupro:items';
const LS_SUBJECTS = 'stupro:subjects';
const LS_PREFS = 'stupro:prefs';

export const state = {
  user: null,
  items: [],
  subjects: [],
  status: hasSupabase ? 'sync' : 'demo', // 'sync' | 'offline' | 'demo'
  prefs: { defaultReminder: '1440' },
};

const listeners = new Set();
export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() {
  listeners.forEach((fn) => fn(state));
}

/* ---------- Préférences (par appareil) ---------- */
try {
  Object.assign(state.prefs, JSON.parse(localStorage.getItem(LS_PREFS) || '{}'));
} catch {}
export function setPref(key, value) {
  state.prefs[key] = value;
  try {
    localStorage.setItem(LS_PREFS, JSON.stringify(state.prefs));
  } catch {}
  emit();
}

/* ---------- Stockage local (mode démo) ---------- */
function lsRead(k) {
  try {
    return JSON.parse(localStorage.getItem(k) || '[]');
  } catch {
    return [];
  }
}
function lsWrite(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

/* ---------- Auth ---------- */
let channel = null;

export async function initAuth() {
  if (!hasSupabase) {
    state.user = { id: 'demo', email: 'Mode démo' };
    await load();
    return;
  }
  const { data } = await supabase.auth.getSession();
  await setUser(data.session?.user ?? null);
  supabase.auth.onAuthStateChange((_e, session) => {
    const next = session?.user ?? null;
    if (next?.id !== state.user?.id) setUser(next);
  });
  window.addEventListener('online', () => {
    state.status = 'sync';
    load();
  });
  window.addEventListener('offline', () => {
    state.status = 'offline';
    emit();
  });
}

async function setUser(user) {
  state.user = user;
  if (channel) {
    supabase.removeChannel(channel);
    channel = null;
  }
  if (user) {
    await load();
    channel = supabase
      .channel('stupro-' + user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: `user_id=eq.${user.id}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'subjects', filter: `user_id=eq.${user.id}` }, load)
      .subscribe();
  } else {
    state.items = [];
    state.subjects = [];
  }
  emit();
}

/** Connexion e-mail + mot de passe (sans e-mail de confirmation : mailer_autoconfirm activé). */
export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  if (!data.session) throw new Error('Compte créé, mais la confirmation par e-mail est encore active côté Supabase.');
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

export async function signOut() {
  if (hasSupabase) await supabase.auth.signOut();
}

/* ---------- Chargement ---------- */
export async function load() {
  if (!hasSupabase) {
    state.items = lsRead(LS_ITEMS);
    state.subjects = lsRead(LS_SUBJECTS);
    emit();
    return;
  }
  const [items, subjects] = await Promise.all([
    supabase.from('items').select('*').order('date').order('time', { nullsFirst: true }),
    supabase.from('subjects').select('*').order('name'),
  ]);
  if (items.error || subjects.error) {
    state.status = 'offline';
  } else {
    state.items = items.data;
    state.subjects = subjects.data;
    state.status = 'sync';
  }
  emit();
}

/* ---------- Items ---------- */
function normalize(input) {
  const remind = input.remind_minutes_before === '' || input.remind_minutes_before == null ? null : Number(input.remind_minutes_before);
  const { due_at, remind_at } = computeTimes(input.date, input.time, remind);
  return {
    type: input.type,
    title: input.title.trim(),
    subject: (input.subject || '').trim(),
    date: input.date,
    time: input.time || null,
    priority: input.priority,
    notes: (input.notes || '').trim(),
    quick: input.type !== 'examen' && Boolean(input.quick),
    remind_minutes_before: remind,
    due_at,
    remind_at,
  };
}

export async function saveItem(input, id) {
  const row = normalize(input);
  if (row.subject) await ensureSubject(row.subject);

  if (!hasSupabase) {
    const items = lsRead(LS_ITEMS);
    if (id) {
      const i = items.findIndex((x) => x.id === id);
      if (i >= 0) items[i] = { ...items[i], ...row };
    } else {
      items.push({ id: uid(), done: false, created_at: new Date().toISOString(), ...row });
    }
    lsWrite(LS_ITEMS, items);
    return load();
  }
  const q = id ? supabase.from('items').update(row).eq('id', id) : supabase.from('items').insert({ ...row, user_id: state.user.id });
  const { error } = await q;
  if (error) throw error;
  return load();
}

/** Titre et type d'une partie : devoir → « X — partie i/n », examen → séance de révision. */
function partOf(parent, i, n) {
  return parent.type === 'examen'
    ? { type: 'etude', title: `Révision : ${parent.title.trim()} (${i}/${n})` }
    : { type: 'devoir', title: `${parent.title.trim()} — partie ${i}/${n}` };
}

/** Crée l'élément principal + une partie par date de `partDates`. */
export async function saveItemWithParts(input, partDates) {
  const parent = normalize(input);
  if (parent.subject) await ensureSubject(parent.subject);
  const n = partDates.length;
  const parts = partDates.map((date, i) =>
    normalize({
      ...input,
      ...partOf(input, i + 1, n),
      date,
      time: '',
      notes: '',
      quick: false,
      remind_minutes_before: input.remind_minutes_before === '' || input.remind_minutes_before == null ? null : 0, // 8h le jour même
    }),
  );

  if (!hasSupabase) {
    const items = lsRead(LS_ITEMS);
    const parentId = uid();
    const base = { done: false, created_at: new Date().toISOString() };
    items.push({ id: parentId, ...base, ...parent, parts: n });
    parts.forEach((p, i) => items.push({ id: uid(), ...base, ...p, parent_id: parentId, part: i + 1, parts: n }));
    lsWrite(LS_ITEMS, items);
    return load();
  }

  const { data, error } = await supabase
    .from('items')
    .insert({ ...parent, parts: n, user_id: state.user.id })
    .select('id')
    .single();
  if (error) throw error;
  const res = await supabase
    .from('items')
    .insert(parts.map((p, i) => ({ ...p, parent_id: data.id, part: i + 1, parts: n, user_id: state.user.id })));
  if (res.error) throw res.error;
  return load();
}

/* ---------- Limite par jour ---------- */
export const DAY_LIMIT = 2; // 2 choses (devoirs / révisions) par jour, les examens ne comptent pas

/** Un élément occupe une place ce jour-là ? (pas les examens, ni les tâches rapides, ni l'échéance d'un devoir découpé) */
function takesSlot(i) {
  return i.type !== 'examen' && !i.quick && !(i.parts && !i.parent_id);
}

/** Nombre de choses déjà prévues ce jour-là (hors `excludeId`). */
export function dayLoad(date, excludeId = null) {
  return state.items.filter((i) => i.date === date && i.id !== excludeId && takesSlot(i)).length;
}

export function freeSlots(date, excludeId = null) {
  return Math.max(0, DAY_LIMIT - dayLoad(date, excludeId));
}

/** Jour libre le plus proche : d'abord avant (jusqu'à aujourd'hui), sinon après. */
export function nearestFreeDay(date, excludeId = null) {
  const today = todayKey();
  for (let d = addDays(date, -1); d >= today; d = addDays(d, -1)) if (freeSlots(d, excludeId)) return d;
  for (let i = 1, d = addDays(date, 1); i <= 60; i++, d = addDays(d, 1)) if (freeSlots(d, excludeId)) return d;
  return null;
}

/**
 * Jours pour `n` parties avant l'échéance, en sautant les jours pleins.
 * Sans `startKey` : les jours libres juste avant l'échéance ; sinon à partir de `startKey`.
 */
export function planParts(dueKey, n, startKey = null) {
  const today = todayKey();
  const last = addDays(dueKey, -1);
  const dates = [];
  if (!startKey) {
    for (let d = last; d >= today && dates.length < n; d = addDays(d, -1)) if (freeSlots(d)) dates.unshift(d);
  } else {
    for (let d = startKey; d <= last && dates.length < n; d = addDays(d, 1)) if (freeSlots(d)) dates.push(d);
  }
  return dates;
}

/** Parties d'un élément principal. */
export function partsOf(id) {
  return state.items.filter((x) => x.parent_id === id).sort((a, b) => a.part - b.part);
}

export async function toggleDone(id) {
  const item = state.items.find((x) => x.id === id);
  if (!item) return;
  item.done = !item.done; // optimiste
  emit();
  if (!hasSupabase) {
    lsWrite(LS_ITEMS, state.items);
    return;
  }
  const { error } = await supabase.from('items').update({ done: item.done }).eq('id', id);
  if (error) load();
}

export async function deleteItem(id) {
  if (!hasSupabase) {
    lsWrite(LS_ITEMS, lsRead(LS_ITEMS).filter((x) => x.id !== id && x.parent_id !== id)); // + ses parties
    return load();
  }
  const { error } = await supabase.from('items').delete().eq('id', id);
  if (error) throw error;
  return load();
}

/* ---------- Matières ---------- */
export function subjectColor(name) {
  const s = state.subjects.find((x) => x.name.toLowerCase() === (name || '').toLowerCase());
  return s ? s.color : 'var(--muted)';
}

function nextColor() {
  const used = new Set(state.subjects.map((s) => s.color));
  return PALETTE.find((c) => !used.has(c)) || PALETTE[state.subjects.length % PALETTE.length];
}

async function ensureSubject(name) {
  if (state.subjects.some((s) => s.name.toLowerCase() === name.toLowerCase())) return;
  await addSubject(name, nextColor());
}

export async function addSubject(name, color = nextColor()) {
  name = name.trim();
  if (!name || state.subjects.some((s) => s.name.toLowerCase() === name.toLowerCase())) return;
  if (!hasSupabase) {
    state.subjects = [...lsRead(LS_SUBJECTS), { id: uid(), name, color }].sort((a, b) => a.name.localeCompare(b.name));
    lsWrite(LS_SUBJECTS, state.subjects);
    return emit();
  }
  const { data, error } = await supabase.from('subjects').insert({ name, color, user_id: state.user.id }).select().single();
  if (error) throw error;
  state.subjects = [...state.subjects, data].sort((a, b) => a.name.localeCompare(b.name));
  emit();
}

export async function updateSubjectColor(id, color) {
  const s = state.subjects.find((x) => x.id === id);
  if (!s) return;
  s.color = color;
  emit();
  if (!hasSupabase) return lsWrite(LS_SUBJECTS, state.subjects);
  await supabase.from('subjects').update({ color }).eq('id', id);
}

export async function deleteSubject(id) {
  state.subjects = state.subjects.filter((x) => x.id !== id);
  emit();
  if (!hasSupabase) return lsWrite(LS_SUBJECTS, state.subjects);
  await supabase.from('subjects').delete().eq('id', id);
}
