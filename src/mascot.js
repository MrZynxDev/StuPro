// Plume parle de ta vraie situation : retards, examens proches, journée en cours.
import { todayKey, daysBetween } from './utils.js';

const TIPS = [
  'Astuce : 25 min de travail, 5 min de pause. Ton cerveau adore ça 🍅',
  'Astuce : commence par la tâche la plus difficile, le reste paraîtra facile.',
  "Astuce : range ton téléphone loin de toi quand tu révises 📵",
  'Astuce : réexpliquer un cours à voix haute, c’est la meilleure révision.',
  'Astuce : bois de l’eau et bouge un peu entre deux séances 💧',
  'Astuce : un petit peu chaque jour vaut mieux que tout la veille.',
];

const CHEERS = ['Bien joué ! ✓', 'Une de moins ! 💪', 'Trop fort, continue comme ça !', 'Hou hou ! Bravo 🦉', 'Ça avance bien ! 🚀'];

/** « de SVT » / « d'Histoire » */
function de(subject) {
  return /^[aeiouyhéèêàâîôû]/i.test(subject) ? `d’${subject}` : `de ${subject}`;
}

function examName(exam, prefix) {
  return exam.subject ? `${prefix} ${de(exam.subject)}` : `${prefix} « ${exam.title} »`;
}

const PRIO = { haute: 0, moyenne: 1, basse: 2 };

/** Liste ordonnée des messages : { mood, text, date? } */
export function mascotMessages(state, now = new Date()) {
  const today = todayKey();
  const h = now.getHours();
  const items = state.items;
  const pending = items.filter((i) => !i.done);
  const msgs = [];

  if (h >= 23 || h < 5) msgs.push({ mood: 'sleepy', text: 'Il est tard… Va dormir, ton cerveau révise pendant la nuit 😴' });

  const late = pending.filter((i) => i.date < today).sort((a, b) => a.date.localeCompare(b.date));
  if (late.length) {
    const n = late.length;
    msgs.push({
      mood: 'worried',
      text: n === 1 ? `« ${late[0].title} » est en retard. On s’y met ?` : `Tu as ${n} tâches en retard. On s’y met ?`,
      date: late[0].date,
    });
  }

  const exams = pending
    .filter((i) => i.type === 'examen' && i.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
  for (const ex of exams.filter((e) => e.date === today)) {
    msgs.push({ mood: 'excited', text: `${examName(ex, 'Examen')} aujourd’hui ! Tu vas gérer 💪`, date: ex.date });
  }
  for (const ex of exams.filter((e) => e.date > today && daysBetween(today, e.date) <= 3)) {
    const n = daysBetween(today, ex.date);
    msgs.push({
      mood: 'worried',
      text: `Ton ${examName(ex, 'examen')} est ${n === 1 ? 'demain' : `dans ${n} jours`}. On révise ?`,
      date: ex.date,
    });
  }

  const todayAll = items.filter((i) => i.date === today && !(i.type === 'examen' && !i.done));
  const todo = todayAll
    .filter((i) => !i.done)
    .sort((a, b) => PRIO[a.priority] - PRIO[b.priority] || (a.time || '99').localeCompare(b.time || '99'));
  if (todo.length) {
    const n = todo.length;
    const quickN = todo.filter((i) => i.quick).length;
    msgs.push({
      mood: 'happy',
      text: `Aujourd’hui : ${n === 1 ? '1 chose' : `${n} choses`} à faire${
        quickN ? ` (dont ${quickN} rapide${quickN > 1 ? 's' : ''} ⚡)` : ''
      }. Commence par « ${todo[0].title} ».`,
      date: today,
    });
  } else if (todayAll.length) {
    msgs.push({ mood: 'proud', text: 'Tout est fait pour aujourd’hui. Bravo ! 🎉', date: today });
  }

  if (!items.length) {
    msgs.push({ mood: 'happy', text: 'Rien de prévu… Ajoute ton prochain devoir ou examen avec le bouton + ✨' });
  } else if (!pending.some((i) => i.date >= today) && !late.length) {
    msgs.push({ mood: 'proud', text: 'Rien à l’horizon. Profite, tu l’as mérité 😎' });
  }

  // Une astuce du jour (stable dans la journée), puis la suivante
  const day = Math.floor(now.getTime() / 86400000);
  msgs.push({ mood: 'happy', text: TIPS[day % TIPS.length] });
  msgs.push({ mood: 'happy', text: TIPS[(day + 1) % TIPS.length] });

  // Salutation selon l'heure sur le premier message
  if (msgs[0].mood !== 'sleepy') {
    const hello = h < 12 ? 'Bonjour !' : h < 18 ? 'Bon après-midi !' : 'Bonsoir !';
    msgs[0] = { ...msgs[0], text: `${hello} ${msgs[0].text}` };
  }
  return msgs;
}

/* ---------- État d'affichage ---------- */
let index = 0;
let lastFirst = '';
let cheer = null; // { text, until, fresh }
let hopNext = false;

export function nextMessage() {
  index++;
  cheer = null;
  hopNext = true;
}

/** Message à afficher maintenant, et s'il faut jouer l'animation de saut. */
export function currentMessage(state) {
  if (cheer && Date.now() < cheer.until) {
    const hop = cheer.fresh;
    cheer.fresh = false;
    return { mood: 'proud', text: cheer.text, hop };
  }
  cheer = null;
  const msgs = mascotMessages(state);
  if (msgs[0].text !== lastFirst) {
    // La situation a changé : on revient au message le plus important
    lastFirst = msgs[0].text;
    index = 0;
  }
  const hop = hopNext;
  hopNext = false;
  return { ...msgs[index % msgs.length], hop };
}

/** Félicitations quand une tâche est cochée ; `rerender` est rappelé à la fin. */
export function celebrate(rerender) {
  cheer = { text: CHEERS[Math.floor(Math.random() * CHEERS.length)], until: Date.now() + 4000, fresh: true };
  setTimeout(rerender, 4100);
}
