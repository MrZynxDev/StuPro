import { state, subjectColor } from '../store.js';
import { esc, toKey, fromKey, todayKey, formatMonth, formatLongDate, pluralItems, relativeDay, isMissed } from '../utils.js';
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

function sortDay(list) {
  return [...list].sort((a, b) => a.done - b.done || (a.time || '').localeCompare(b.time || ''));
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
    const chips = list
      .slice(0, 2)
      .map(
        (it) =>
          `<span class="chip ${it.done ? 'is-done' : ''} ${isMissed(it) ? 'is-missed' : ''} ${it.type === 'examen' ? 'chip-exam' : ''}" style="--subject:${esc(subjectColor(it.subject))}">${it.done ? '<b class="mark">✓</b>' : isMissed(it) ? '<b class="mark">✗</b>' : ''}<span class="chip-text">${esc(it.subject || it.title)}</span></span>`,
      )
      .join('');
    const dots = list
      .slice(0, 4)
      .map((it) => `<i style="--subject:${esc(subjectColor(it.subject))}" class="${it.done ? 'is-done' : ''} ${isMissed(it) ? 'is-missed' : ''}">${isMissed(it) ? '✗' : ''}</i>`)
      .join('');
    cells += `<button class="day ${outside ? 'outside' : ''} ${key === today ? 'today' : ''} ${key === ui.selected ? 'selected' : ''}"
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
