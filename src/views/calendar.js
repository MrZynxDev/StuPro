import { state, subjectColor } from '../store.js';
import { esc, toKey, fromKey, todayKey, formatMonth, formatLongDate, pluralItems, relativeDay, isMissed, daysBetween } from '../utils.js';
import { itemCard } from '../components/itemCard.js';
import { owlSvg } from '../components/owl.js';
import { currentMessage, nextMessage } from '../mascot.js';
import { icons } from '../icons.js';

export const ui = {
  selected: todayKey(),
  year: new Date().getFullYear(),
  month: new Date().getMonth(),
};

export function selectDate(key) {
  ui.selected = key;
  const d = fromKey(key);
  ui.year = d.getFullYear();
  ui.month = d.getMonth();
}

function byDate() {
  const map = new Map();
  for (const it of state.items) {
    if (!map.has(it.date)) map.set(it.date, []);
    map.get(it.date).push(it);
  }
  return map;
}

const PRIO_RANK = { haute: 0, moyenne: 1, basse: 2 };

/** Ordre dans un jour : non faits d'abord, examens en tête, puis priorité, puis heure. */
function sortDay(list) {
  return [...list].sort(
    (a, b) =>
      a.done - b.done ||
      (b.type === 'examen') - (a.type === 'examen') ||
      PRIO_RANK[a.priority] - PRIO_RANK[b.priority] ||
      (a.time || '').localeCompare(b.time || ''),
  );
}

/** Examen encore à venir (pas fait, pas passé) : il « brûle ». */
const isHotExam = (it, today) => it.type === 'examen' && !it.done && it.date >= today;

/** Classes communes chip / point : état, type et priorité. */
function itemClasses(it, today) {
  const missed = isMissed(it);
  return [
    it.done ? 'is-done' : '',
    missed ? 'is-missed' : '',
    isHotExam(it, today) ? 'is-exam' : '',
    it.quick && !it.done && !missed ? 'is-quick' : '',
    !it.done && !missed ? `prio-${it.priority}` : '',
  ].join(' ');
}

function chipHtml(it, today) {
  const mark = it.done ? '✓' : isMissed(it) ? '✗' : isHotExam(it, today) ? '🔥' : it.quick ? '⚡' : '';
  return `<span class="chip ${itemClasses(it, today)}" style="--subject:${esc(subjectColor(it.subject))}">${
    mark ? `<b class="mark">${mark}</b>` : ''
  }<span class="chip-text">${esc(it.subject || it.title)}</span>${
    it.priority === 'haute' && !it.done && !isMissed(it) ? '<sup class="prio-bang">!</sup>' : ''
  }</span>`;
}

function dotHtml(it, today) {
  const glyph = isMissed(it) ? '✗' : isHotExam(it, today) ? '🔥' : it.quick && !it.done ? '⚡' : '';
  return `<i style="--subject:${esc(subjectColor(it.subject))}" class="${itemClasses(it, today)}">${glyph}</i>`;
}

/** Plume la chouette + sa bulle (remplace l'ancienne bannière « Prochain examen »). */
function mascotCard() {
  if (state.prefs.showMascot === false) return '';
  const m = currentMessage(state);
  const bubbleTag = m.date ? 'button' : 'div';
  return `<section class="mascot ${m.hop ? 'hop' : ''}" aria-live="polite">
    <button class="owl-btn" data-owl aria-label="Plume la chouette : message suivant">${owlSvg(m.mood)}</button>
    <${bubbleTag} class="bubble" ${m.date ? `data-goto="${esc(m.date)}"` : ''}>
      <span class="bubble-text">${esc(m.text)}</span>
      <span class="bubble-hint">Plume 🦉 · touche-moi pour la suite</span>
    </${bubbleTag}>
  </section>`;
}

export function renderCalendar() {
  const map = byDate();
  const today = todayKey();
  const first = new Date(ui.year, ui.month, 1);
  const offset = (first.getDay() + 6) % 7; // semaine commence lundi
  const start = new Date(ui.year, ui.month, 1 - offset);
  const daysInMonth = new Date(ui.year, ui.month + 1, 0).getDate();
  const weeks = Math.ceil((offset + daysInMonth) / 7);

  let cells = '';
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = toKey(d);
    const list = sortDay(map.get(key) || []);
    const outside = d.getMonth() !== ui.month;
    const chips = list.slice(0, 2).map((it) => chipHtml(it, today)).join('');
    const dots = list.slice(0, 4).map((it) => dotHtml(it, today)).join('');
    const exam = list.find((it) => isHotExam(it, today));
    const fire = exam ? `has-exam ${daysBetween(today, exam.date) <= 3 ? 'exam-soon' : ''}` : '';
    cells += `<button class="day ${fire} ${outside ? 'outside' : ''} ${key === today ? 'today' : ''} ${key === ui.selected ? 'selected' : ''}"
        data-date="${key}" aria-label="${formatLongDate(key)}, ${pluralItems(list.length)}">
      <span class="day-num">${d.getDate()}</span>
      <span class="chips">${chips}${list.length > 2 ? `<span class="more">+${list.length - 2}</span>` : ''}</span>
      <span class="dots">${dots}</span>
    </button>`;
  }

  const dayItems = sortDay(map.get(ui.selected) || []);
  const isToday = ui.selected === today;

  return `
  <div class="calendar-layout">
    <section class="cal-panel">
      ${mascotCard()}
      <div class="cal-head">
        <h2>${formatMonth(ui.year, ui.month)}</h2>
        <div class="cal-nav">
          ${isToday && ui.month === new Date().getMonth() ? '' : `<button class="btn btn-ghost btn-sm" data-cal="today">Aujourd'hui</button>`}
          <button class="icon-btn" data-cal="prev" aria-label="Mois précédent">${icons.left}</button>
          <button class="icon-btn" data-cal="next" aria-label="Mois suivant">${icons.right}</button>
        </div>
      </div>
      <div class="cal-grid" role="grid">
        ${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d) => `<div class="weekday">${d}</div>`).join('')}
        ${cells}
      </div>
      <div class="legend" aria-hidden="true">
        <span><b class="lg-fire">🔥</b> Examen</span>
        <span><i class="lg-dot"></i> Devoir / Étude</span>
        <span><i class="lg-dot lg-hot"></i> Important</span>
        <span><i class="lg-dot lg-low"></i> Peu important</span>
        <span><b class="lg-quick">⚡</b> Rapide</span>
      </div>
    </section>

    <section class="day-panel">
      <div class="day-head">
        <div>
          <div class="eyebrow">${isToday ? "Aujourd'hui" : relativeDay(ui.selected)}</div>
          <h2>${formatLongDate(ui.selected)}</h2>
        </div>
        <span class="count">${pluralItems(dayItems.length)}</span>
      </div>
      <div class="list">
        ${
          dayItems.length
            ? dayItems.map((it) => itemCard(it)).join('')
            : `<div class="empty">
                <p>Rien de prévu ce jour-là.</p>
                <button class="btn btn-ghost" data-add-date="${ui.selected}">${icons.plus} Ajouter</button>
              </div>`
        }
      </div>
    </section>
  </div>`;
}

export function bindCalendar(root, rerender) {
  root.querySelectorAll('.day').forEach((el) =>
    el.addEventListener('click', () => {
      selectDate(el.dataset.date);
      rerender();
    }),
  );
  root.querySelector('.bubble[data-goto]')?.addEventListener('click', (e) => {
    selectDate(e.currentTarget.dataset.goto);
    rerender();
  });
  root.querySelector('[data-owl]')?.addEventListener('click', () => {
    nextMessage();
    rerender();
  });
  root.querySelectorAll('[data-cal]').forEach((el) =>
    el.addEventListener('click', () => {
      const a = el.dataset.cal;
      if (a === 'today') selectDate(todayKey());
      else {
        const d = new Date(ui.year, ui.month + (a === 'next' ? 1 : -1), 1);
        ui.year = d.getFullYear();
        ui.month = d.getMonth();
      }
      rerender();
    }),
  );

  // Swipe horizontal sur la grille pour changer de mois
  const grid = root.querySelector('.cal-grid');
  let x0 = null;
  grid.addEventListener('touchstart', (e) => (x0 = e.touches[0].clientX), { passive: true });
  grid.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) < 60) return;
    const d = new Date(ui.year, ui.month + (dx < 0 ? 1 : -1), 1);
    ui.year = d.getFullYear();
    ui.month = d.getMonth();
    rerender();
  });
}
