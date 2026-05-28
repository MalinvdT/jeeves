/* ==========================================================
   Jeeves — din personliga assistent
   Allt körs i webbläsaren, data sparas i localStorage.
   ========================================================== */

"use strict";

// -----------------------------------------------------------
//  Kategorier
// -----------------------------------------------------------
const CATEGORIES = [
  { key: "arbete",       name: "Arbete",            icon: "💼", color: "var(--cat-work)",      keywords: ["möte", "möten", "jobb", "arbete", "klient", "ärende", "chefen", "kontoret", "konferens", "samtal"] },
  { key: "fritid",       name: "Fritid",            icon: "🌿", color: "var(--cat-leisure)",   keywords: ["fritid", "fika", "promenad", "bio", "film", "restaurang", "middag", "vänner", "kväll", "helg"] },
  { key: "fodelsedagar", name: "Födelsedagar",      icon: "🎂", color: "var(--cat-birthday)",  keywords: ["födelsedag", "fyller", "födelsedagar", "kalas"] },
  { key: "tradgard",     name: "Trädgård",          icon: "🌷", color: "var(--cat-garden)",    keywords: ["trädgård", "plantera", "rensa", "klippa gräs", "klippa gräset", "blommor", "rabatt", "kompost"] },
  { key: "hushall",      name: "Hushåll",           icon: "🏠", color: "var(--cat-home)",      keywords: ["städa", "tvätta", "dammsuga", "diska", "köket", "badrum", "hushåll", "sopor", "tvätt"] },
  { key: "kontakter",    name: "Kontaktuppgifter",  icon: "📇", color: "var(--cat-contacts)",  keywords: ["telefonnummer", "adress", "email", "e-post", "kontakt", "kontaktuppgift", "nummer"] },
  { key: "inkop_affar",  name: "Inköp Affär",       icon: "🛒", color: "var(--cat-shop)",      keywords: ["handla", "köpa", "köp", "mjölk", "bröd", "mat", "ica", "coop", "willys", "lidl", "affären", "mataffär"] },
  { key: "inkop_ovrigt", name: "Inköp Övrigt",      icon: "🛍️", color: "var(--cat-shopx)",     keywords: ["beställa", "beställ", "skor", "kläder", "present", "presenter", "kalmar", "amazon", "ikea"] },
  { key: "utgifter",     name: "Kommande utgifter", icon: "💰", color: "var(--cat-expense)",   keywords: ["betala", "faktura", "räkning", "hyra", "el", "försäkring", "skatt", "lån", "amortering"] },
  { key: "skola",        name: "Skola",             icon: "🎒", color: "var(--cat-school)",    keywords: ["skola", "skolan", "läxa", "läxor", "prov", "lektion", "lärare", "utvecklingssamtal"] },
  { key: "traning_paus", name: "Träning / Paus",    icon: "🧘", color: "var(--cat-rest)",      keywords: ["träna", "träning", "gym", "löpning", "spring", "yoga", "promenad", "vila", "paus", "meditation"] },
];
const CAT_BY_KEY = Object.fromEntries(CATEGORIES.map(c => [c.key, c]));

// -----------------------------------------------------------
//  State + persistens
// -----------------------------------------------------------
const STORAGE_KEY = "jeeves.v2";

const state = {
  tasks: [],          // {id, title, category, dueDate, dueTime, completed, notes, recurrence, createdAt}
  settings: { name: "Malin", notificationsEnabled: false, people: [] },
  view: "dashboard",  // dashboard | list | calendar | settings
  currentCategory: null,
  calView: "week",    // day | week | month | year
  calCursor: new Date(),
  editingId: null,
  showCompleted: false,
};

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (Array.isArray(data.tasks)) state.tasks = data.tasks;
    if (data.settings) Object.assign(state.settings, data.settings);
  } catch (e) { console.warn("Kunde inte läsa sparad data:", e); }
}
function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    tasks: state.tasks,
    settings: state.settings,
  }));
}

// -----------------------------------------------------------
//  Datum-hjälpare (svenska)
// -----------------------------------------------------------
const DOW_LONG  = ["söndag", "måndag", "tisdag", "onsdag", "torsdag", "fredag", "lördag"];
const DOW_SHORT = ["sön", "mån", "tis", "ons", "tor", "fre", "lör"];
const MON_LONG  = ["januari","februari","mars","april","maj","juni","juli","augusti","september","oktober","november","december"];
const MON_SHORT = ["jan","feb","mar","apr","maj","jun","jul","aug","sep","okt","nov","dec"];

function pad(n) { return String(n).padStart(2, "0"); }
function ymd(d) { return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; }
function isoDate(d) { return ymd(d); }
function parseISO(s) {
  if (!s) return null;
  const [y, m, day] = s.split("-").map(Number);
  return new Date(y, m - 1, day);
}
function startOfDay(d) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate()+n); return x; }
function addMonths(d, n) { const x = new Date(d); x.setMonth(x.getMonth()+n); return x; }
function startOfWeek(d) {
  // Måndag som första veckodag
  const x = startOfDay(d);
  const dow = (x.getDay() + 6) % 7; // mån=0
  x.setDate(x.getDate() - dow);
  return x;
}
function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function sameDay(a, b) { return a && b && ymd(a) === ymd(b); }

function fmtLongDate(d) {
  return `${DOW_LONG[d.getDay()]} ${d.getDate()} ${MON_LONG[d.getMonth()]} ${d.getFullYear()}`;
}
function fmtShortDate(d) {
  return `${d.getDate()} ${MON_SHORT[d.getMonth()]}`;
}
function fmtTaskDate(iso) {
  if (!iso) return "Inget datum";
  const d = parseISO(iso);
  const today = startOfDay(new Date());
  const diff = Math.round((startOfDay(d) - today) / 86400000);
  if (diff === 0) return "Idag";
  if (diff === 1) return "Imorgon";
  if (diff === -1) return "Igår";
  if (diff > 1 && diff < 7) return DOW_LONG[d.getDay()];
  if (diff < 0 && diff > -7) return `${DOW_LONG[d.getDay()]} (förra veckan)`;
  return `${d.getDate()} ${MON_LONG[d.getMonth()]}${d.getFullYear() !== today.getFullYear() ? " " + d.getFullYear() : ""}`;
}

// -----------------------------------------------------------
//  Uppgifter
// -----------------------------------------------------------
function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

function addTask(t) {
  const task = {
    id: uid(),
    title: (t.title || "").trim(),
    category: t.category || "fritid",
    dueDate: t.dueDate || null,
    dueTime: t.dueTime || null,
    endTime: t.endTime || null,
    completed: false,
    notes: t.notes || "",
    recurrence: t.recurrence || null,
    priority: t.priority || "normal",   // hög | normal
    person: t.person || null,
    createdAt: new Date().toISOString(),
  };
  state.tasks.push(task);
  save();
  return task;
}
function updateTask(id, patch) {
  const i = state.tasks.findIndex(t => t.id === id);
  if (i === -1) return;
  state.tasks[i] = { ...state.tasks[i], ...patch };
  save();
}
function deleteTask(id) {
  state.tasks = state.tasks.filter(t => t.id !== id);
  save();
}
function toggleComplete(id) {
  const t = state.tasks.find(t => t.id === id);
  if (!t) return;
  const wasCompleted = t.completed;
  t.completed = !t.completed;
  // Återkommande: skapa nästa
  if (t.completed && t.recurrence && t.dueDate) {
    const next = nextRecurrence(parseISO(t.dueDate), t.recurrence);
    addTask({ ...t, dueDate: ymd(next), completed: false });
  }
  // Ljud + konfetti
  if (!wasCompleted && t.completed) {
    chime("check");
    if (t.priority === "hög") confetti();
  }
  save();
}

// ---------- Ljud (Web Audio) ----------
let _audioCtx = null;
function chime(type = "check") {
  if (state.settings.soundsEnabled === false) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!_audioCtx) _audioCtx = new AC();
    const ctx = _audioCtx;
    const playTone = (freq, dur, vol, when = 0) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, ctx.currentTime + when);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + when);
      o.stop(ctx.currentTime + when + dur);
    };
    if (type === "check") { playTone(880, 0.14, 0.07); playTone(1320, 0.14, 0.05, 0.05); }
    else if (type === "add") { playTone(523, 0.12, 0.06); playTone(659, 0.14, 0.05, 0.06); }
    else if (type === "delete") { playTone(330, 0.12, 0.05); }
    else if (type === "open") { playTone(660, 0.08, 0.04); }
  } catch (e) { /* ignore */ }
}

function confetti() {
  const root = document.getElementById("confetti");
  if (!root) return;
  const colors = ["#6c54da", "#0e9c6d", "#d94896", "#e8956f", "#c79410", "#3b6dd6", "#df7c1e"];
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight * 0.4;
  for (let i = 0; i < 80; i++) {
    const p = document.createElement("div");
    p.className = "confetti-piece";
    p.style.left = cx + "px";
    p.style.top = cy + "px";
    p.style.background = colors[i % colors.length];
    p.style.setProperty("--dx", (Math.random() * 700 - 350) + "px");
    p.style.animationDelay = (Math.random() * 0.15) + "s";
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    root.appendChild(p);
    setTimeout(() => p.remove(), 1700);
  }
}
function nextRecurrence(d, rec) {
  if (rec === "daily")   return addDays(d, 1);
  if (rec === "weekly")  return addDays(d, 7);
  if (rec === "monthly") return addMonths(d, 1);
  if (rec === "yearly")  { const x = new Date(d); x.setFullYear(x.getFullYear()+1); return x; }
  return d;
}

// För återkommande events i kalendern: räkna ut "synliga" instanser inom intervall
function expandTaskInstances(task, rangeStart, rangeEnd) {
  if (!task.dueDate) return [];
  const base = parseISO(task.dueDate);
  if (!task.recurrence) {
    return (base >= rangeStart && base <= rangeEnd) ? [{ ...task, _date: base }] : [];
  }
  const out = [];
  let cur = new Date(base);
  // Spola bakåt om base är efter rangeEnd? Vi väntar oss att rangeEnd >= base mestadels.
  // Spola framåt tills inom range eller förbi.
  const step = task.recurrence;
  const safety = 1000;
  let i = 0;
  // Hitta första instans >= rangeStart
  while (cur < rangeStart && i++ < safety) cur = nextRecurrence(cur, step);
  while (cur <= rangeEnd && i++ < safety) {
    out.push({ ...task, _date: new Date(cur) });
    cur = nextRecurrence(cur, step);
  }
  return out;
}

// -----------------------------------------------------------
//  Navigation
// -----------------------------------------------------------
function go(view, opts = {}) {
  state.view = view;
  if (view === "list" && opts.cat) state.currentCategory = opts.cat;
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById("view-" + view).classList.add("active");

  document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
  let sel;
  if (view === "list") sel = `.nav-item[data-cat="${opts.cat}"]`;
  else sel = `.nav-item[data-nav="${view}"]`;
  const btn = document.querySelector(sel);
  if (btn) btn.classList.add("active");

  render();
}

// -----------------------------------------------------------
//  Render
// -----------------------------------------------------------
function render() {
  renderSidebarCategories();
  if (state.view === "dashboard") renderDashboard();
  if (state.view === "list")      renderList();
  if (state.view === "calendar")  renderCalendar();
  if (state.view === "settings")  renderSettings();
}

function tickClock() {
  const now = new Date();
  const el = document.getElementById("topClockTxt");
  if (el) el.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function isoWeek(d) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((date - firstThursday) / 86400000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
}

// (renderQuickStats borttagen — innehåll integrerat i hero-chips på dashboarden)

function renderSidebarCategories() {
  const el = document.getElementById("categoryNav");
  if (!el) return;
  const counts = {};
  for (const t of state.tasks) if (!t.completed) counts[t.category] = (counts[t.category] || 0) + 1;
  el.innerHTML = CATEGORIES.map(c => {
    const active = state.view === "list" && state.currentCategory === c.key ? "active" : "";
    const n = counts[c.key] || 0;
    return `<button class="nav-item ${active}" data-nav="list" data-cat="${c.key}">
      <span class="nav-cat-dot" style="background:${c.color}"></span>
      <span class="nav-label">${c.icon} ${c.name}</span>
      <span class="nav-badge">${n || ""}</span>
    </button>`;
  }).join("");
  el.querySelectorAll(".nav-item").forEach(b => {
    b.addEventListener("click", () => go("list", { cat: b.dataset.cat }));
  });
}

// ---------- Dashboard (magasin-stil "Idag") ----------
function renderDashboard() {
  renderTodayHero();
  renderTimeline();
  renderCategoryTiles();
  renderTodayLists();
}

function renderTodayHero() {
  const now = new Date();
  const name = state.settings.name || "Malin";
  const hour = now.getHours();
  const phase = timeOfDay(hour);
  // Wodehouse-Jeeves talar värdigt och med viss litterär elegans
  const greet =
    phase === "natt"      ? "En lugn natt"
    : phase === "morgon"  ? "En vacker morgon"
    : phase === "förmiddag" ? "En förträfflig förmiddag"
    : phase === "eftermiddag" ? "En behaglig eftermiddag"
    : phase === "kväll"   ? "En stilla kväll"
    : "Hälsningar";

  // Hero bakgrund — soluppgångsgradient som ändras efter tid på dygnet
  const bg = document.getElementById("heroBg");
  if (bg) bg.style.background = heroGradient(phase);

  // Greeting
  const g = document.getElementById("heroGreeting");
  if (g) g.innerHTML = `${greet}, <span class="accent">${escapeHtml(name)}</span>`;

  // Datum
  const d = document.getElementById("heroDate");
  if (d) d.textContent = `${capFirst(DOW_LONG[now.getDay()])} den ${now.getDate()} ${MON_LONG[now.getMonth()]} · Vecka ${isoWeek(now)}`;

  // Dag på året
  const doy = document.getElementById("dayOfYear");
  if (doy) {
    const start = new Date(now.getFullYear(), 0, 0);
    const diff = (now - start) / 86400000;
    doy.textContent = `Dag ${Math.floor(diff)} av ${isLeap(now.getFullYear()) ? 366 : 365}`;
  }

  // Mening från Jeeves
  const saying = document.getElementById("heroSaying");
  if (saying) saying.textContent = jeevesSaying(now);

  // Stat-chips
  const today = startOfDay(now);
  const todays = expandRange(today, today).filter(t => !t.completed);
  const week = expandRange(today, addDays(today, 7)).filter(t => !t.completed);
  const urgent = todays.filter(t => t.priority === "hög");
  const meetings = todays.filter(t => t.category === "arbete" && t.dueTime);
  const chips = document.getElementById("heroChips");
  if (chips) {
    const tiles = [
      { label: "Att göra idag", value: todays.length,   ico: "📋", action: () => scrollToBlock(".today-grid") },
      { label: "Möten",         value: meetings.length, ico: "📅", action: () => { state.calView = "day"; go("calendar"); } },
      { label: "Bråttom",       value: urgent.length,   ico: "🔥", action: () => scrollToBlock(".today-grid"), cls: urgent.length ? "urgent" : "" },
      { label: "Denna vecka",   value: week.length,     ico: "🗓️", action: () => { state.calView = "week"; go("calendar"); } },
    ];
    chips.innerHTML = tiles.map(t => `
      <button class="hero-chip ${t.cls || ""}" data-label="${t.label}">
        <span class="chip-ico">${t.ico}</span>
        <span class="chip-num">${t.value}</span>
        <span class="chip-label">${t.label}</span>
      </button>`).join("");
    chips.querySelectorAll(".hero-chip").forEach((btn, i) => btn.addEventListener("click", tiles[i].action));
  }

  // Butler SVG + tal
  renderButler(phase, todays);
}

function timeOfDay(h) {
  if (h < 5)  return "natt";
  if (h < 10) return "morgon";
  if (h < 13) return "förmiddag";
  if (h < 18) return "eftermiddag";
  if (h < 22) return "kväll";
  return "natt";
}

function heroGradient(phase) {
  const grads = {
    natt:        "linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%)",
    morgon:      "linear-gradient(135deg, #fde68a 0%, #fb923c 35%, #f472b6 70%, #c084fc 100%)",
    förmiddag:   "linear-gradient(135deg, #fef3c7 0%, #fde68a 35%, #fb923c 70%, #f472b6 100%)",
    eftermiddag: "linear-gradient(135deg, #fbbf24 0%, #f59e0b 35%, #db2777 70%, #7c3aed 100%)",
    kväll:       "linear-gradient(135deg, #7c2d12 0%, #be185d 35%, #6d28d9 70%, #1e1b4b 100%)",
  };
  return grads[phase] || grads.förmiddag;
}

function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

function jeevesSaying(now) {
  const today = startOfDay(now);
  const todays = expandRange(today, today).filter(t => !t.completed);
  const urgent = todays.filter(t => t.priority === "hög");
  const done = state.tasks.filter(t => t.completed && t.dueDate === ymd(today)).length;
  const hour = now.getHours();
  const n = todays.length;
  const sak = k => k === 1 ? "angelägenhet" : "angelägenheter";

  // En tonalitet i Wodehouse-Jeeves anda: värdig, beläst, försynt rådgivande.
  if (n === 0) {
    if (done > 0) return `Frun har på ett synnerligen tillfredsställande sätt avverkat ${done} ${done === 1 ? "punkt" : "punkter"} i dag. Eftermiddagen står till fruns förfogande, om jag får uttrycka det så.`;
    return "Schemat förefaller, om jag tillåts en observation, märkbart oförvägrat. Jag står i beredskap för instruktioner.";
  }
  if (urgent.length > 0) {
    return `Tillåt mig att uppmärksamma frun på ${urgent.length} ${urgent.length === 1 ? "ärende" : "ärenden"} av brådskande natur. Spinoza framhåller att vad som icke kan undvikas bör avhandlas omgående — jag är böjd att hålla med.`;
  }
  if (hour < 10) {
    return `God morgon, frun. ${n} ${sak(n)} står på dagens schema. Skulle frun måhända önska en kopp kaffe innan vi skrider till verket?`;
  }
  if (hour < 13) {
    return `Förmiddagen fortskrider. ${n} ${sak(n)} återstår — i fullt hanterbar mängd, om jag får säga det.`;
  }
  if (hour < 18) {
    return `Eftermiddagen erbjuder ${n} kvarvarande ${sak(n)}. Jag har tagit mig friheten att ordna dem i tillbörlig följd.`;
  }
  if (hour >= 18 && hour < 22) {
    if (done > 0) return `Frun har avverkat ${done} ${done === 1 ? "punkt" : "punkter"} under dagen — sannerligen anmärkningsvärt. ${n} ${sak(n)} kvar, men kvällen är ungs ung.`;
    return `Kvällen har inträtt. ${n} ${sak(n)} återstår — det vore icke oklokt att flytta något till morgondagen.`;
  }
  return "Natten är till för vila. Schemat avvaktar fruns behag i morgon.";
}

function scrollToBlock(sel) {
  const el = document.querySelector(sel);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------- Butler-karaktär (SVG) — i Wodehouse-anda ----------
function renderButler(phase, todaysTasks) {
  const el = document.getElementById("butler");
  if (!el) return;

  // Egen uppladdad bild har företräde, annars public-domain-illustration från Strand 1922
  if (state.settings.butlerImage) {
    el.innerHTML = `<img src="${state.settings.butlerImage}" alt="Jeeves" class="butler-img"/>`;
  } else {
    el.innerHTML = `<img src="jeeves.jpg" alt="Jeeves illustrerad av A. Wallis Mills, The Strand Magazine, 1922 (public domain)" class="butler-img butler-img-default"/>
      <div class="butler-credit">Illustration: A. Wallis Mills, <i>The Strand</i> 1922 · public domain</div>`;
  }

  // Speech bubble text
  const txt = document.getElementById("speechText");
  if (txt) {
    const speeches = [
      "Vad får jag göra för frun idag?",
      "Var god och tala in — jag noterar.",
      "Frun behöver blott rabbla, så ordnar jag förteckningen.",
      "Anförtro mig ärendena, så vinner frun tid till finare ting.",
      "Sannerligen, mikrofonen står till fruns förfogande.",
    ];
    txt.textContent = speeches[Math.floor(Date.now() / (1000 * 60 * 5)) % speeches.length];
  }
}

function jeevesPortraitSVG(phase) {
  // En värdig porträttillustration i vintage-stil — inspirerad av tidiga 1900-talets bokillustrationer.
  // Inga element från upphovsrättsskyddade bildkällor; egen tolkning av karaktären.
  const isNight = phase === "natt";
  return `
  <svg viewBox="0 0 220 260" xmlns="http://www.w3.org/2000/svg" class="butler-svg" aria-label="Jeeves porträtt">
    <defs>
      <radialGradient id="vignette" cx="50%" cy="40%" r="65%">
        <stop offset="0%" stop-color="#fff" stop-opacity=".55"/>
        <stop offset="70%" stop-color="#fff" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="coat" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#1c1a2e"/>
        <stop offset="100%" stop-color="#0a0a18"/>
      </linearGradient>
      <linearGradient id="skin" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#f4d5b3"/>
        <stop offset="100%" stop-color="#c89c70"/>
      </linearGradient>
      <linearGradient id="skinShadow" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#c89c70" stop-opacity=".6"/>
        <stop offset="100%" stop-color="#c89c70" stop-opacity="0"/>
      </linearGradient>
    </defs>

    <!-- Bakgrund vignett -->
    <circle cx="110" cy="110" r="100" fill="url(#vignette)"/>

    <!-- Axlar / kragens skugga ger djup -->
    <ellipse cx="110" cy="220" rx="80" ry="14" fill="#000" opacity=".18"/>

    <!-- Tailcoat med klassiska revärer -->
    <path d="M 30 200 Q 30 175 70 168 L 110 180 L 150 168 Q 190 175 190 200 L 200 260 L 20 260 Z" fill="url(#coat)"/>
    <!-- Lapel-glans -->
    <path d="M 70 168 L 110 185 L 95 178 Z" fill="#fff" opacity=".06"/>
    <path d="M 150 168 L 110 185 L 125 178 Z" fill="#fff" opacity=".06"/>

    <!-- Skjorta (V från kragen) -->
    <path d="M 95 178 L 110 215 L 125 178 Z" fill="#fbfaf6"/>

    <!-- Bröstficka med snusnäsduk -->
    <rect x="158" y="200" width="20" height="3" fill="#fbfaf6" opacity=".75"/>
    <rect x="160" y="197" width="6" height="6" fill="#fbfaf6"/>

    <!-- Wing-krage (uppstående) -->
    <path d="M 88 170 L 95 178 L 95 188 L 85 188 Z" fill="#fbfaf6" stroke="#d8d2c4" stroke-width=".5"/>
    <path d="M 132 170 L 125 178 L 125 188 L 135 188 Z" fill="#fbfaf6" stroke="#d8d2c4" stroke-width=".5"/>

    <!-- Bow tie (svart, klassisk) -->
    <path d="M 92 184 L 80 178 L 80 198 L 92 192 Z" fill="#15131f"/>
    <path d="M 128 184 L 140 178 L 140 198 L 128 192 Z" fill="#15131f"/>
    <ellipse cx="110" cy="188" rx="4" ry="5" fill="#15131f"/>

    <!-- Hals -->
    <path d="M 96 162 L 96 175 Q 110 178 124 175 L 124 162 Z" fill="url(#skin)"/>
    <path d="M 96 168 Q 110 174 124 168" stroke="#a37a52" stroke-width="1" fill="none" opacity=".5"/>

    <!-- Huvud (oval, värdig form) -->
    <ellipse cx="110" cy="118" rx="42" ry="52" fill="url(#skin)"/>
    <!-- Ansiktets skuggsida -->
    <path d="M 110 70 Q 152 80 152 118 Q 152 162 110 170 Z" fill="url(#skinShadow)" opacity=".5"/>

    <!-- Vikande hårfäste — antydan av en hårkrans -->
    <path d="M 78 92 Q 110 70 142 92 Q 138 88 110 84 Q 82 88 78 92 Z" fill="#f4d5b3" opacity=".3"/>
    <!-- Hår vid sidorna (tunt, gråsprängt) -->
    <path d="M 70 100 Q 65 88 80 84 L 84 130 Q 72 128 70 105 Z" fill="#4a4036"/>
    <path d="M 150 100 Q 155 88 140 84 L 136 130 Q 148 128 150 105 Z" fill="#4a4036"/>
    <!-- Hårtotter (subtila gråstrån) -->
    <path d="M 78 96 L 82 92" stroke="#8a7a6a" stroke-width="1" stroke-linecap="round"/>
    <path d="M 142 96 L 138 92" stroke="#8a7a6a" stroke-width="1" stroke-linecap="round"/>

    <!-- Ögonbryn — sammandragna i mild eftertanke -->
    <path d="M 82 110 Q 90 106 98 110" stroke="#3d2817" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M 122 110 Q 130 106 138 110" stroke="#3d2817" stroke-width="2" fill="none" stroke-linecap="round"/>

    <!-- Ögon (sega, intelligenta) -->
    <ellipse cx="92" cy="120" rx="2.5" ry="${isNight ? "1" : "3"}" fill="#1c1a2e"/>
    <ellipse cx="128" cy="120" rx="2.5" ry="${isNight ? "1" : "3"}" fill="#1c1a2e"/>

    <!-- Pince-nez / runda glasögon i mässing -->
    <circle cx="92" cy="120" r="11" fill="none" stroke="#9c7838" stroke-width="1.4"/>
    <circle cx="128" cy="120" r="11" fill="none" stroke="#9c7838" stroke-width="1.4"/>
    <line x1="103" y1="120" x2="117" y2="120" stroke="#9c7838" stroke-width="1.4"/>
    <line x1="81" y1="120" x2="72" y2="122" stroke="#9c7838" stroke-width="1.2"/>
    <line x1="139" y1="120" x2="148" y2="122" stroke="#9c7838" stroke-width="1.2"/>
    <!-- Glasreflex -->
    <ellipse cx="88" cy="116" rx="2.5" ry="1.5" fill="#fff" opacity=".5"/>
    <ellipse cx="124" cy="116" rx="2.5" ry="1.5" fill="#fff" opacity=".5"/>

    <!-- Näsa (smal, distingerad) -->
    <path d="M 110 122 Q 108 135 105 144 Q 110 147 115 144 Q 112 135 110 122" fill="#c89c70" opacity=".4"/>
    <path d="M 110 122 L 107 142" stroke="#a37a52" stroke-width=".8" opacity=".4"/>

    <!-- Mun — komponerad, antydan av leende -->
    <path d="M 99 152 Q 110 156 121 152" stroke="#6e3a1e" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <!-- Skugga under läpparna -->
    <path d="M 102 156 Q 110 158 118 156" stroke="#6e3a1e" stroke-width=".6" fill="none" opacity=".4"/>

    <!-- Kindbensskugga -->
    <ellipse cx="76" cy="135" rx="6" ry="10" fill="#a37a52" opacity=".15"/>
    <ellipse cx="144" cy="135" rx="6" ry="10" fill="#a37a52" opacity=".15"/>

    <!-- Hakans skugga -->
    <ellipse cx="110" cy="166" rx="14" ry="3" fill="#a37a52" opacity=".25"/>
  </svg>`;

  // Speech bubble text
  const txt = document.getElementById("speechText");
  if (txt) {
    const speeches = [
      "Vad får jag göra för frun idag?",
      "Var god och tala in — jag noterar.",
      "Frun behöver blott rabbla, så ordnar jag förteckningen.",
      "Anförtro mig ärendena, så vinner frun tid till finare ting.",
      "Sannerligen, mikrofonen står till fruns förfogande.",
    ];
    txt.textContent = speeches[Math.floor(Date.now() / (1000 * 60 * 5)) % speeches.length];
  }
}

// ---------- Tidslinje för dagen ----------
function renderTimeline() {
  const rail = document.getElementById("timelineRail");
  if (!rail) return;
  const today = startOfDay(new Date());
  const items = expandRange(today, today).filter(t => t.dueTime).sort((a, b) => (a.dueTime || "").localeCompare(b.dueTime || ""));
  const subEl = document.getElementById("timelineSub");

  const startH = 6, endH = 23, hours = endH - startH;
  // Visuell skala: 60px per timme
  const pxPerHour = 80;
  const totalW = hours * pxPerHour;

  // "Nu"-markör
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes() - startH * 60;
  const nowLeft = (nowMin / 60) * pxPerHour;
  const nowVisible = nowMin >= 0 && nowMin <= hours * 60;

  // Bygg HTML
  let html = `<div class="rail-inner" style="min-width:${totalW + 80}px">`;
  // Timmar
  html += `<div class="rail-hours">`;
  for (let h = startH; h <= endH; h++) {
    html += `<div class="rail-hour" style="left:${(h - startH) * pxPerHour}px">${pad(h)}</div>`;
  }
  html += `</div>`;
  // Spår
  html += `<div class="rail-track">`;
  for (let h = startH; h <= endH; h++) {
    html += `<div class="rail-tick" style="left:${(h - startH) * pxPerHour}px"></div>`;
  }
  // Events
  for (const it of items) {
    const startMin = timeToMinutes(it.dueTime) - startH * 60;
    const endMin = (timeToMinutes(it.endTime) || timeToMinutes(it.dueTime) + 30) - startH * 60;
    if (startMin < 0) continue;
    const left = (startMin / 60) * pxPerHour;
    const width = Math.max(80, ((endMin - startMin) / 60) * pxPerHour - 6);
    const cat = CAT_BY_KEY[it.category];
    const prio = it.priority === "hög" ? "🔥 " : "";
    const timeLabel = it.endTime ? `${it.dueTime}–${it.endTime}` : it.dueTime;
    html += `<div class="rail-event chip-${cat.key}" data-id="${it.id}" style="left:${left}px; width:${width}px;" title="${escapeHtml(it.title)}">
      <div class="re-time">${timeLabel}</div>
      <div class="re-title">${prio}${cat.icon} ${escapeHtml(it.title)}</div>
    </div>`;
  }
  if (nowVisible) {
    html += `<div class="rail-now" style="left:${nowLeft}px"><span class="now-dot"></span><span class="now-label">nu</span></div>`;
  }
  html += `</div></div>`;
  rail.innerHTML = html;

  // Subtitle
  if (subEl) {
    subEl.textContent = items.length === 0
      ? "Inga tidsbundna händelser idag — klicka för att lägga till"
      : `${items.length} tidsbundna ${items.length === 1 ? "händelse" : "händelser"}`;
  }

  // Klick på event = redigera
  rail.querySelectorAll(".rail-event").forEach(el => {
    el.addEventListener("click", () => openEdit(el.dataset.id));
  });
  // Skrolla till nu första gången
  if (nowVisible) setTimeout(() => { rail.scrollLeft = Math.max(0, nowLeft - 200); }, 50);
}

// ---------- Kategoripaneler ----------
function renderCategoryTiles() {
  const el = document.getElementById("categoryTiles");
  if (!el) return;
  const today = startOfDay(new Date());
  el.innerHTML = CATEGORIES.map(c => {
    const tasks = state.tasks.filter(t => t.category === c.key && !t.completed);
    const todays = tasks.filter(t => t.dueDate === ymd(today)).length;
    const urgent = tasks.filter(t => t.priority === "hög").length;
    return `<button class="cat-panel" data-cat="${c.key}" data-key="${c.key}">
      <div class="cat-panel-bg cat-bg-${c.key}"></div>
      <div class="cat-panel-content">
        <div class="cat-panel-top">
          <span class="cat-panel-ico">${c.icon}</span>
          ${urgent ? `<span class="cat-flame">🔥 ${urgent}</span>` : ""}
        </div>
        <div class="cat-panel-name">${c.name}</div>
        <div class="cat-panel-stats">
          <span class="cat-stat-big">${tasks.length}</span>
          <span class="cat-stat-sub">${tasks.length === 1 ? "punkt" : "punkter"}${todays ? ` · ${todays} idag` : ""}</span>
        </div>
      </div>
    </button>`;
  }).join("");
  el.querySelectorAll(".cat-panel").forEach(btn => {
    btn.addEventListener("click", () => go("list", { cat: btn.dataset.cat }));
  });
}

// ---------- Idag-listor ----------
function renderTodayLists() {
  const today = startOfDay(new Date());
  const in7 = addDays(today, 7);

  const todayList = document.getElementById("todayTasks");
  const todays = expandRange(today, today).filter(t => !t.completed);
  todays.sort((a, b) => {
    if (a.priority === "hög" && b.priority !== "hög") return -1;
    if (a.priority !== "hög" && b.priority === "hög") return 1;
    return (a.dueTime || "99:99").localeCompare(b.dueTime || "99:99");
  });
  todayList.innerHTML = todays.map(taskRow).join("");
  document.getElementById("todayEmpty").classList.toggle("hidden", todays.length > 0);
  const tc = document.getElementById("todayCount");
  if (tc) tc.textContent = todays.length ? `${todays.length} ${todays.length === 1 ? "sak" : "saker"}` : "";

  const upcomingList = document.getElementById("upcomingTasks");
  const upcoming = expandRange(addDays(today, 1), in7).filter(t => !t.completed && t.category !== "fodelsedagar");
  upcomingList.innerHTML = upcoming.map(taskRow).join("");
  document.getElementById("upcomingEmpty").classList.toggle("hidden", upcoming.length > 0);

  const bdays = expandRange(today, addDays(today, 60)).filter(t => t.category === "fodelsedagar");
  bdays.sort((a, b) => a._date - b._date);
  document.getElementById("upcomingBdays").innerHTML = bdays.map(taskRow).join("");
  document.getElementById("bdayEmpty").classList.toggle("hidden", bdays.length > 0);
}

// Plocka instanser (inkl. återkommande) inom intervall
function expandRange(start, end) {
  const out = [];
  for (const t of state.tasks) {
    if (!t.dueDate) continue;
    if (t.recurrence) {
      out.push(...expandTaskInstances(t, startOfDay(start), startOfDay(end)));
    } else {
      const d = parseISO(t.dueDate);
      if (d >= startOfDay(start) && d <= startOfDay(end)) out.push({ ...t, _date: d });
    }
  }
  return out;
}

function taskRow(t) {
  const cat = CAT_BY_KEY[t.category];
  const dateLabel = t._date ? fmtTaskDate(ymd(t._date)) : fmtTaskDate(t.dueDate);
  const timeStr = t.dueTime ? (t.endTime ? `${t.dueTime}–${t.endTime}` : t.dueTime) : "";
  const time = timeStr ? ` · ${timeStr}` : "";
  const prio = t.priority === "hög" ? `<span class="prio-flag" title="Bråttom">🔥</span>` : "";
  return `
    <li class="${t.completed ? "done" : ""} ${t.priority === "hög" ? "high" : ""}" data-id="${t.id}">
      <span class="check ${t.completed ? "checked" : ""}" data-act="toggle"></span>
      <div class="task-main">
        <div class="task-title">${prio}${escapeHtml(t.title)}</div>
        <div class="task-meta">
          <span class="task-cat-chip chip-${cat.key}">${cat.icon} ${cat.name}</span>
          ${t.person ? `<span class="person-chip">👤 ${escapeHtml(t.person)}</span>` : ""}
          <span>${dateLabel}${time}</span>
          ${t.recurrence ? `<span>↻ ${recLabel(t.recurrence)}</span>` : ""}
          ${t.notes ? `<span title="${escapeHtml(t.notes)}">📝</span>` : ""}
        </div>
      </div>
      <div class="task-actions">
        <button class="icon-btn" data-act="edit" title="Redigera">✏️</button>
        <button class="icon-btn" data-act="delete" title="Ta bort">🗑️</button>
      </div>
    </li>`;
}
function recLabel(r) {
  return { daily:"varje dag", weekly:"varje vecka", monthly:"varje månad", yearly:"varje år" }[r] || r;
}
function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

// ---------- Listvy ----------
function renderList() {
  const cat = CAT_BY_KEY[state.currentCategory];
  if (!cat) return;
  document.getElementById("listIcon").textContent = cat.icon;
  document.getElementById("listName").textContent = cat.name;

  const filter = (document.getElementById("listFilter").value || "").toLowerCase();
  let items = state.tasks.filter(t => t.category === cat.key);
  if (!state.showCompleted) items = items.filter(t => !t.completed);
  if (filter) items = items.filter(t => t.title.toLowerCase().includes(filter) || (t.notes||"").toLowerCase().includes(filter));

  items.sort((a,b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });

  document.getElementById("listItems").innerHTML = items.map(taskRow).join("");
  document.getElementById("listEmpty").classList.toggle("hidden", items.length > 0);
}

// ---------- Kalender ----------
function renderCalendar() {
  const view = state.calView;
  const c = state.calCursor;
  const label = document.getElementById("calLabel");
  const body = document.getElementById("calBody");

  document.querySelectorAll(".seg-btn[data-calview]").forEach(b => {
    b.classList.toggle("active", b.dataset.calview === view);
  });

  if (view === "day")   { label.textContent = fmtLongDate(c);                          body.innerHTML = renderDay(c); }
  if (view === "week")  { label.textContent = weekLabel(c);                            body.innerHTML = renderWeek(c); }
  if (view === "month") { label.textContent = `${MON_LONG[c.getMonth()]} ${c.getFullYear()}`; body.innerHTML = renderMonth(c); }
  if (view === "year")  { label.textContent = String(c.getFullYear());                 body.innerHTML = renderYear(c); }

  wireCalendarClicks();
}

function weekLabel(d) {
  const s = startOfWeek(d);
  const e = addDays(s, 6);
  const wk = isoWeek(s);
  return `Vecka ${wk} · ${s.getDate()} ${MON_SHORT[s.getMonth()]} – ${e.getDate()} ${MON_SHORT[e.getMonth()]} ${e.getFullYear()}`;
}

// Tidsrutnät-konstanter
const CAL_START_HOUR = 7;
const CAL_END_HOUR = 22;
const CAL_SLOT_PX = 56;
const CAL_DAY_SLOT_PX = 64;

function timeToMinutes(hhmm) {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
}

function renderDay(d) {
  const items = expandRange(d, d);
  const timed = items.filter(it => it.dueTime);
  const allday = items.filter(it => !it.dueTime);
  const isToday = sameDay(d, new Date());

  // Sidopanel: hela dagen + lista
  let side = "";
  if (allday.length) {
    side += `<div class="card"><h3>📋 Att göra idag</h3><ul class="task-list">${allday.map(taskRow).join("")}</ul></div>`;
  } else {
    side += `<div class="card"><h3>📋 Att göra idag</h3><p class="empty">Inget utan tid idag. 🌟</p></div>`;
  }

  // Tidsrutnät
  let grid = `<div class="cal-day-grid"><div class="hours">`;
  // Timkolumn
  grid += `<div class="hour-col">`;
  for (let h = CAL_START_HOUR; h <= CAL_END_HOUR; h++) grid += `<div class="hour-label">${pad(h)}:00</div>`;
  grid += `</div>`;
  // Day column med slots och events
  grid += `<div class="col">`;
  for (let h = CAL_START_HOUR; h <= CAL_END_HOUR; h++) grid += `<div class="slot" data-hour="${h}"></div>`;
  // Events absolutpositionerade
  for (const it of timed) {
    const startMin = timeToMinutes(it.dueTime);
    const endMin = timeToMinutes(it.endTime) || startMin + 30;
    const offsetMin = startMin - CAL_START_HOUR * 60;
    if (offsetMin < 0) continue;
    const top = (offsetMin / 60) * CAL_DAY_SLOT_PX;
    const height = Math.max(28, ((endMin - startMin) / 60) * CAL_DAY_SLOT_PX - 4);
    const cat = CAT_BY_KEY[it.category];
    const timeLabel = it.endTime ? `${it.dueTime}–${it.endTime}` : it.dueTime;
    const prio = it.priority === "hög" ? "🔥 " : "";
    grid += `<div class="cal-event chip-${cat.key} ${it.priority === "hög" ? "high" : ""}" data-id="${it.id}" style="top:${top}px; height:${height}px;">
      <div class="ev-time">${timeLabel}</div>
      <div class="ev-title">${prio}${cat.icon} ${escapeHtml(it.title)}</div>
    </div>`;
  }
  // Now line
  if (isToday) {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const offsetMin = nowMin - CAL_START_HOUR * 60;
    if (offsetMin >= 0 && offsetMin <= (CAL_END_HOUR - CAL_START_HOUR + 1) * 60) {
      const top = (offsetMin / 60) * CAL_DAY_SLOT_PX;
      grid += `<div class="now-line" style="top:${top}px"></div>`;
    }
  }
  grid += `</div></div></div>`;

  return `<div class="cal-day-wrap">${grid}<aside class="cal-day-side">${side}</aside></div>`;
}

function renderWeek(d) {
  const s = startOfWeek(d);
  const items = expandRange(s, addDays(s, 6));
  const today = startOfDay(new Date());
  const timed = items.filter(it => it.dueTime);
  const allday = items.filter(it => !it.dueTime);

  // Header
  let head = `<div class="cal-week-head"><div class="corner"></div>`;
  for (let i = 0; i < 7; i++) {
    const day = addDays(s, i);
    head += `<div class="col ${sameDay(day, today) ? "today" : ""}" data-date="${ymd(day)}">
      <div class="dow">${DOW_SHORT[day.getDay()]}</div>
      <div class="num">${day.getDate()}</div>
    </div>`;
  }
  head += `</div>`;

  // All-day rad (om något)
  let alldayRow = `<div class="cal-allday"><div class="label">Hela dagen</div>`;
  for (let i = 0; i < 7; i++) {
    const day = addDays(s, i);
    const dayAll = allday.filter(it => sameDay(it._date, day));
    alldayRow += `<div class="cell" data-date="${ymd(day)}">${dayAll.map(it => {
      const cat = CAT_BY_KEY[it.category];
      const prio = it.priority === "hög" ? "🔥" : "";
      return `<div class="pill chip-${cat.key}" data-id="${it.id}" title="${escapeHtml(it.title)}">${prio}${cat.icon} ${escapeHtml(it.title)}</div>`;
    }).join("")}</div>`;
  }
  alldayRow += `</div>`;

  // Body: hour col + 7 day cols
  let body = `<div class="cal-week-body">`;
  body += `<div class="hour-col">`;
  for (let h = CAL_START_HOUR; h <= CAL_END_HOUR; h++) body += `<div class="hour-label">${pad(h)}</div>`;
  body += `</div>`;
  for (let i = 0; i < 7; i++) {
    const day = addDays(s, i);
    const dayTimed = timed.filter(it => sameDay(it._date, day));
    body += `<div class="day-col ${sameDay(day, today) ? "today" : ""}">`;
    for (let h = CAL_START_HOUR; h <= CAL_END_HOUR; h++) body += `<div class="slot" data-hour="${h}" data-date="${ymd(day)}"></div>`;
    for (const it of dayTimed) {
      const startMin = timeToMinutes(it.dueTime);
      const endMin = timeToMinutes(it.endTime) || startMin + 30;
      const offsetMin = startMin - CAL_START_HOUR * 60;
      if (offsetMin < 0) continue;
      const top = (offsetMin / 60) * CAL_SLOT_PX;
      const height = Math.max(24, ((endMin - startMin) / 60) * CAL_SLOT_PX - 2);
      const cat = CAT_BY_KEY[it.category];
      const timeLabel = it.endTime ? `${it.dueTime}–${it.endTime}` : it.dueTime;
      const prio = it.priority === "hög" ? "🔥 " : "";
      body += `<div class="cal-event chip-${cat.key} ${it.priority === "hög" ? "high" : ""}" data-id="${it.id}" style="top:${top}px; height:${height}px;">
        <div class="ev-time">${timeLabel}</div>
        <div class="ev-title">${prio}${escapeHtml(it.title)}</div>
      </div>`;
    }
    body += `</div>`;
  }
  body += `</div>`;

  return `<div class="cal-week-grid">${head}${alldayRow}${body}</div>`;
}

function renderMonth(d) {
  const first = startOfMonth(d);
  const gridStart = startOfWeek(first);
  const today = startOfDay(new Date());
  const items = expandRange(gridStart, addDays(gridStart, 41));
  let html = `<div class="cal-month">`;
  for (const dn of ["Mån","Tis","Ons","Tor","Fre","Lör","Sön"]) html += `<div class="dayhead">${dn}</div>`;
  for (let i = 0; i < 42; i++) {
    const day = addDays(gridStart, i);
    const inMonth = day.getMonth() === d.getMonth();
    const dayItems = items.filter(it => sameDay(it._date, day));
    html += `<div class="cal-cell ${inMonth ? "" : "dim"} ${sameDay(day, today) ? "today" : ""}" data-date="${ymd(day)}">
      <div class="num">${day.getDate()}</div>
      ${dayItems.slice(0,3).map(it => {
        const cat = CAT_BY_KEY[it.category];
        return `<span class="pill chip-${cat.key}" data-id="${it.id}" title="${escapeHtml(it.title)}">${cat.icon} ${escapeHtml(it.title)}</span>`;
      }).join("")}
      ${dayItems.length > 3 ? `<span class="more">+${dayItems.length - 3} till</span>` : ""}
    </div>`;
  }
  html += `</div>`;
  return html;
}

function renderYear(d) {
  const year = d.getFullYear();
  const today = startOfDay(new Date());
  let html = `<div class="cal-year">`;
  for (let m = 0; m < 12; m++) {
    const first = new Date(year, m, 1);
    const gridStart = startOfWeek(first);
    const items = expandRange(gridStart, addDays(gridStart, 41));
    const itemsByDay = {};
    for (const it of items) {
      const k = ymd(it._date);
      (itemsByDay[k] ||= []).push(it);
    }
    html += `<div class="ym"><h3>${MON_LONG[m]}</h3><div class="mini">`;
    for (const dn of ["M","T","O","T","F","L","S"]) html += `<div class="d head">${dn}</div>`;
    for (let i = 0; i < 42; i++) {
      const day = addDays(gridStart, i);
      const k = ymd(day);
      const inMonth = day.getMonth() === m;
      const has = !!itemsByDay[k];
      html += `<div class="d ${inMonth ? "" : "dim"} ${has ? "has" : ""} ${sameDay(day, today) ? "today" : ""}" data-date="${k}">${inMonth ? day.getDate() : ""}</div>`;
    }
    html += `</div></div>`;
  }
  html += `</div>`;
  return html;
}

function wireCalendarClicks() {
  // Events (har data-id)
  document.querySelectorAll("#calBody [data-id]").forEach(el => {
    el.addEventListener("click", e => { e.stopPropagation(); openEdit(el.dataset.id); });
  });
  // Tidsslots (data-hour + data-date) — skapa med tid
  document.querySelectorAll("#calBody .slot[data-hour]").forEach(el => {
    el.addEventListener("click", e => {
      e.stopPropagation();
      const date = el.dataset.date || ymd(state.calCursor);
      openCreate({ dueDate: date, dueTime: pad(el.dataset.hour) + ":00" });
    });
  });
  // Veckohuvud (klick → byt till dagvy för den dagen)
  document.querySelectorAll("#calBody .cal-week-head .col[data-date]").forEach(el => {
    el.addEventListener("click", () => {
      state.calCursor = parseISO(el.dataset.date);
      state.calView = "day";
      document.querySelectorAll(".seg-btn[data-calview]").forEach(b => b.classList.toggle("active", b.dataset.calview === "day"));
      renderCalendar();
    });
  });
  // Allday-celler — skapa utan tid för den dagen
  document.querySelectorAll("#calBody .cal-allday .cell[data-date]").forEach(el => {
    el.addEventListener("click", e => {
      if (e.target.closest(".pill")) return;
      openCreate({ dueDate: el.dataset.date });
    });
  });
  // Månadsceller — klick → dagvy
  document.querySelectorAll("#calBody .cal-month .cal-cell[data-date]").forEach(el => {
    el.addEventListener("click", () => {
      state.calCursor = parseISO(el.dataset.date);
      state.calView = "day";
      document.querySelectorAll(".seg-btn[data-calview]").forEach(b => b.classList.toggle("active", b.dataset.calview === "day"));
      renderCalendar();
    });
  });
  // Årsceller — klick → dagvy
  document.querySelectorAll("#calBody .cal-year .d[data-date]").forEach(el => {
    el.addEventListener("click", () => {
      state.calCursor = parseISO(el.dataset.date);
      state.calView = "day";
      document.querySelectorAll(".seg-btn[data-calview]").forEach(b => b.classList.toggle("active", b.dataset.calview === "day"));
      renderCalendar();
    });
  });
}

// ---------- Inställningar ----------
function renderSettings() {
  document.getElementById("settingName").value = state.settings.name || "";
  renderPeople();
  renderButlerPreview();
  const status = document.getElementById("notifsStatus");
  if (!("Notification" in window)) status.textContent = "Webbläsaren stöder inte påminnelser.";
  else if (Notification.permission === "granted") status.textContent = "✅ Påminnelser är aktiverade.";
  else if (Notification.permission === "denied") status.textContent = "⛔ Påminnelser är blockerade i webbläsaren.";
  else status.textContent = "Påminnelser är inte aktiverade än.";
}
function renderButlerPreview() {
  const el = document.getElementById("butlerPreview");
  if (!el) return;
  if (state.settings.butlerImage) {
    el.innerHTML = `<img src="${state.settings.butlerImage}" alt="Jeeves" class="butler-preview-img"/>`;
  } else {
    el.innerHTML = `<div class="butler-preview-fallback">${jeevesPortraitSVG("förmiddag")}</div>`;
  }
}

function renderPeople() {
  const list = state.settings.people || [];
  const el = document.getElementById("peopleList");
  if (!el) return;
  el.innerHTML = list.length
    ? list.map(p => `<span class="person-tag">👤 ${escapeHtml(p)} <button class="person-x" data-name="${escapeHtml(p)}" title="Ta bort">✕</button></span>`).join("")
    : `<p class="muted small">Inga familjemedlemmar tillagda än.</p>`;
  el.querySelectorAll(".person-x").forEach(b => b.addEventListener("click", () => {
    state.settings.people = (state.settings.people || []).filter(p => p !== b.dataset.name);
    save(); renderPeople();
  }));
}

// -----------------------------------------------------------
//  Modal: lägg till / redigera
// -----------------------------------------------------------
function openCreate(prefill = {}) {
  state.editingId = null;
  document.getElementById("modalTitle").textContent = "Lägg till";
  document.getElementById("modalDelete").classList.add("hidden");
  fillCategorySelect();
  fillPersonSelect();
  document.getElementById("fTitle").value = prefill.title || "";
  document.getElementById("fCategory").value = prefill.category || guessCategory(prefill.title || "") || (state.currentCategory || "fritid");
  document.getElementById("fDate").value = prefill.dueDate || "";
  document.getElementById("fTime").value = prefill.dueTime || "";
  document.getElementById("fEndTime").value = prefill.endTime || "";
  document.getElementById("fRecurrence").value = prefill.recurrence || "";
  document.getElementById("fPriority").value = prefill.priority || "normal";
  document.getElementById("fPerson").value = prefill.person || "";
  document.getElementById("fNotes").value = prefill.notes || "";
  showModal("modal");
  setTimeout(() => document.getElementById("fTitle").focus(), 50);
}
function openEdit(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  state.editingId = id;
  document.getElementById("modalTitle").textContent = "Redigera";
  document.getElementById("modalDelete").classList.remove("hidden");
  fillCategorySelect();
  fillPersonSelect();
  document.getElementById("fTitle").value = t.title;
  document.getElementById("fCategory").value = t.category;
  document.getElementById("fDate").value = t.dueDate || "";
  document.getElementById("fTime").value = t.dueTime || "";
  document.getElementById("fEndTime").value = t.endTime || "";
  document.getElementById("fRecurrence").value = t.recurrence || "";
  document.getElementById("fPriority").value = t.priority || "normal";
  document.getElementById("fPerson").value = t.person || "";
  document.getElementById("fNotes").value = t.notes || "";
  showModal("modal");
}
function fillCategorySelect() {
  const sel = document.getElementById("fCategory");
  sel.innerHTML = CATEGORIES.map(c => `<option value="${c.key}">${c.icon}  ${c.name}</option>`).join("");
}
function fillPersonSelect() {
  const sel = document.getElementById("fPerson");
  const people = state.settings.people || [];
  sel.innerHTML = `<option value="">(ingen)</option>` +
    people.map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");
}
function saveModal() {
  const title = document.getElementById("fTitle").value.trim();
  if (!title) { toast("Skriv något i beskrivningen."); return; }
  const data = {
    title,
    category:   document.getElementById("fCategory").value,
    dueDate:    document.getElementById("fDate").value || null,
    dueTime:    document.getElementById("fTime").value || null,
    endTime:    document.getElementById("fEndTime").value || null,
    recurrence: document.getElementById("fRecurrence").value || null,
    priority:   document.getElementById("fPriority").value || "normal",
    person:     document.getElementById("fPerson").value || null,
    notes:      document.getElementById("fNotes").value.trim(),
  };
  if (state.editingId) {
    updateTask(state.editingId, data);
    toast("Justeringen är noterad, frun.");
  } else {
    addTask(data);
    chime("add");
    toast("Mycket väl. Tillagt: " + title);
  }
  hideModal("modal");
  render();
}
function showModal(id) { document.getElementById(id).classList.remove("hidden"); }
function hideModal(id) { document.getElementById(id).classList.add("hidden"); }

// -----------------------------------------------------------
//  Röstinmatning + parsning (svenska)
// -----------------------------------------------------------
let recognition = null;
let voiceTranscript = "";
let voiceParsed = null;

function ensureRecognition() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  if (recognition) return recognition;
  recognition = new SR();
  recognition.lang = "sv-SE";
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  recognition.continuous = false;

  recognition.onresult = (e) => {
    let s = "";
    for (let i = 0; i < e.results.length; i++) s += e.results[i][0].transcript;
    voiceTranscript = s;
    document.getElementById("voiceTranscript").textContent = s;
  };
  recognition.onend = () => {
    document.getElementById("voiceIndicator").classList.remove("listening");
    document.getElementById("voiceStatus").textContent = "Klart. Granska och spara.";
    document.getElementById("voiceMic").textContent = "🎤 Spela in igen";
    if (voiceTranscript.trim()) {
      voiceParsed = parseSwedish(voiceTranscript);
      showParsed(voiceParsed);
      document.getElementById("voiceAccept").classList.remove("hidden");
    }
  };
  recognition.onerror = (e) => {
    document.getElementById("voiceIndicator").classList.remove("listening");
    document.getElementById("voiceStatus").textContent = "Kunde inte höra (" + e.error + "). Försök igen.";
  };
  return recognition;
}

function openVoice() {
  voiceTranscript = "";
  voiceParsed = null;
  document.getElementById("voiceTranscript").textContent = "";
  document.getElementById("voiceResult").classList.add("hidden");
  document.getElementById("voiceAccept").classList.add("hidden");
  document.getElementById("voiceMic").textContent = "🎤 Starta";
  document.getElementById("voiceStatus").textContent = "Tryck på mikrofonen och prata på svenska.";

  if (!ensureRecognition()) {
    // Fallback: lägg till manuellt
    hideModal("voiceModal");
    openCreate();
    toast("Röstinmatning stöds inte i den här webbläsaren — använd Edge eller Chrome. Lägg till manuellt så länge.");
    return;
  }
  showModal("voiceModal");
}

function startListening() {
  ensureRecognition();
  voiceTranscript = "";
  document.getElementById("voiceTranscript").textContent = "";
  document.getElementById("voiceResult").classList.add("hidden");
  document.getElementById("voiceAccept").classList.add("hidden");
  document.getElementById("voiceStatus").textContent = "Lyssnar… prata på svenska.";
  document.getElementById("voiceIndicator").classList.add("listening");
  try { recognition.start(); }
  catch (e) { /* redan igång */ }
}

function showParsed(p) {
  const el = document.getElementById("voiceResult");
  const items = Array.isArray(p) ? p : [p];
  const sharedDate = items[0]?.dueDate;
  const sharedTime = items[0]?.dueTime;
  const sharedEnd  = items[0]?.endTime;
  const sharedRec  = items[0]?.recurrence;
  const sharedPrio = items[0]?.priority;
  const sharedPerson = items[0]?.person;

  const meta = `
    <div class="parsed-meta">
      <span>📅 ${sharedDate ? fmtTaskDate(sharedDate) + ` (${sharedDate})` : "Inget datum"}</span>
      <span>⏰ ${sharedTime ? sharedTime + (sharedEnd ? "–" + sharedEnd : "") : "—"}</span>
      ${sharedRec ? `<span>↻ ${recLabel(sharedRec)}</span>` : ""}
      ${sharedPrio === "hög" ? `<span>🔥 Bråttom</span>` : ""}
      ${sharedPerson ? `<span>👤 ${escapeHtml(sharedPerson)}</span>` : ""}
    </div>`;

  const list = items.map(it => {
    const cat = CAT_BY_KEY[it.category];
    return `<li><span class="task-cat-chip chip-${cat.key}">${cat.icon} ${cat.name}</span> ${escapeHtml(it.title)}</li>`;
  }).join("");

  el.innerHTML = `
    <h3>Jeeves förstod ${items.length > 1 ? items.length + " saker:" : ":"}</h3>
    ${meta}
    <ul class="parsed-list">${list}</ul>`;
  el.classList.remove("hidden");
}

function acceptVoice() {
  if (!voiceParsed) return;
  const items = Array.isArray(voiceParsed) ? voiceParsed : [voiceParsed];
  items.forEach(addTask);
  chime("add");
  toast(items.length === 1 ? "Mycket väl. Tillagt: " + items[0].title : `Sannerligen — ${items.length} ärenden noterade.`);
  hideModal("voiceModal");
  render();
}

// --- Svensk parser ---
const SV_NUM = {
  "noll":0,"en":1,"ett":1,"två":2,"tre":3,"fyra":4,"fem":5,"sex":6,"sju":7,"åtta":8,"nio":9,"tio":10,
  "elva":11,"tolv":12,"tretton":13,"fjorton":14,"femton":15,"sexton":16,"sjutton":17,"arton":18,"nitton":19,
  "tjugo":20,"trettio":30,"fyrtio":40,"femtio":50,
  "tjugoett":21,"tjugoen":21,"tjugotvå":22,"tjugotre":23,
};
const SV_ORDINAL = {
  "första":1,"andra":2,"tredje":3,"fjärde":4,"femte":5,"sjätte":6,"sjunde":7,"åttonde":8,"nionde":9,"tionde":10,
  "elfte":11,"tolfte":12,"trettonde":13,"fjortonde":14,"femtonde":15,"sextonde":16,"sjuttonde":17,"artonde":18,"nittonde":19,
  "tjugonde":20,"tjugoförsta":21,"tjugoandra":22,"tjugotredje":23,"tjugofjärde":24,"tjugofemte":25,
  "tjugosjätte":26,"tjugosjunde":27,"tjugoåttonde":28,"tjugonionde":29,"trettionde":30,"trettioförsta":31,
};
const SV_MONTHS = { "januari":0,"februari":1,"mars":2,"april":3,"maj":4,"juni":5,"juli":6,"augusti":7,"september":8,"oktober":9,"november":10,"december":11 };
const SV_DOW = { "söndag":0,"måndag":1,"tisdag":2,"onsdag":3,"torsdag":4,"fredag":5,"lördag":6 };

function parseSwedish(text) {
  const orig = text;
  const s = " " + text.toLowerCase().replace(/[!?]/g, " ").replace(/\s+/g, " ") + " ";

  // ------- Datum -------
  let dueDate = null;
  const today = startOfDay(new Date());

  if (/\bi dag\b|\bidag\b/.test(s)) dueDate = ymd(today);
  else if (/\bi ?morgon\b|\bimorgon\b/.test(s)) dueDate = ymd(addDays(today, 1));
  else if (/\b(i ?övermorgon|övermorgon)\b/.test(s)) dueDate = ymd(addDays(today, 2));
  else if (/\bi ?går\b|\bigår\b/.test(s)) dueDate = ymd(addDays(today, -1));
  else if (/\bom en vecka\b|\bnästa vecka\b/.test(s)) dueDate = ymd(addDays(today, 7));
  else if (/\bom en månad\b|\bnästa månad\b/.test(s)) dueDate = ymd(addMonths(today, 1));
  else if (/\bom (\d+) dagar?\b/.test(s)) {
    const n = parseInt(s.match(/\bom (\d+) dagar?\b/)[1], 10);
    dueDate = ymd(addDays(today, n));
  } else {
    // Veckodag
    for (const [name, dow] of Object.entries(SV_DOW)) {
      const re = new RegExp(`\\b(på |nästa |kommande )?${name}\\b`);
      if (re.test(s)) {
        let d = new Date(today);
        let diff = (dow - d.getDay() + 7) % 7;
        if (diff === 0) diff = 7;
        if (/nästa /.test(s) && diff < 7) diff += 7;
        dueDate = ymd(addDays(d, diff));
        break;
      }
    }
  }
  // "12 juni"
  if (!dueDate) {
    const ms = s.match(/\b(\d{1,2})\s+(januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december)\b/);
    if (ms) {
      const day = parseInt(ms[1], 10);
      const mon = SV_MONTHS[ms[2]];
      const y = today.getFullYear();
      const d = new Date(y, mon, day);
      if (d < today) d.setFullYear(y + 1);
      dueDate = ymd(d);
    }
  }
  // "tolfte juni"
  if (!dueDate) {
    for (const [word, n] of Object.entries(SV_ORDINAL)) {
      const re = new RegExp(`\\b${word}\\s+(januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december)\\b`);
      const m = s.match(re);
      if (m) {
        const mon = SV_MONTHS[m[1]];
        const y = today.getFullYear();
        const d = new Date(y, mon, n);
        if (d < today) d.setFullYear(y + 1);
        dueDate = ymd(d);
        break;
      }
    }
  }
  // ISO och 12/6
  if (!dueDate) {
    const m1 = s.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
    if (m1) dueDate = `${m1[1]}-${pad(+m1[2])}-${pad(+m1[3])}`;
    const m2 = !dueDate && s.match(/\b(\d{1,2})[\/](\d{1,2})(?:[\/](\d{2,4}))?\b/);
    if (m2) {
      const d = +m2[1], mo = +m2[2], y = m2[3] ? (+m2[3] < 100 ? 2000 + +m2[3] : +m2[3]) : today.getFullYear();
      const dt = new Date(y, mo - 1, d);
      if (!m2[3] && dt < today) dt.setFullYear(y + 1);
      dueDate = ymd(dt);
    }
  }

  // ------- Tid: först intervall (mellan/till/-), sedan enskild -------
  let dueTime = null, endTime = null;

  // Numeriskt intervall: "13:00-14:00" eller "13.00-14.00"
  const r1 = s.match(/\b(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})\b/);
  if (r1) {
    dueTime = `${pad(+r1[1])}:${r1[2]}`;
    endTime = `${pad(+r1[3])}:${r1[4]}`;
  }
  // "13 - 14" utan minuter
  if (!dueTime) {
    const r2 = s.match(/\b(?:kl(?:ockan)?\.?\s*)?(\d{1,2})\s*[-–]\s*(\d{1,2})\b/);
    if (r2 && /\bkl/.test(s)) {
      dueTime = `${pad(+r2[1])}:00`;
      endTime = `${pad(+r2[2])}:00`;
    }
  }
  // "mellan 13 och 14", "mellan 13:00 och 14:00", "från 13 till 14"
  if (!dueTime) {
    const r3 = s.match(/\b(?:mellan|från)\s+(?:kl(?:ockan)?\.?\s*)?(\d{1,2})(?:[:.](\d{2}))?\s+(?:och|till|t\.?o\.?m|-|–)\s+(?:kl(?:ockan)?\.?\s*)?(\d{1,2})(?:[:.](\d{2}))?\b/);
    if (r3) {
      dueTime = `${pad(+r3[1])}:${r3[2] || "00"}`;
      endTime = `${pad(+r3[3])}:${r3[4] || "00"}`;
    }
  }
  // "klockan 13 till 14"
  if (!dueTime) {
    const r4 = s.match(/\bkl(?:ockan)?\.?\s*(\d{1,2})(?:[:.](\d{2}))?\s+(?:till|t\.?o\.?m)\s+(\d{1,2})(?:[:.](\d{2}))?\b/);
    if (r4) {
      dueTime = `${pad(+r4[1])}:${r4[2] || "00"}`;
      endTime = `${pad(+r4[3])}:${r4[4] || "00"}`;
    }
  }
  // "mellan tretton och fjorton" (textnummer)
  if (!dueTime) {
    const r5 = s.match(/\b(?:mellan|från)\s+(?:kl(?:ockan)?\.?\s*)?([a-zåäö]+)\s+(?:och|till)\s+(?:kl(?:ockan)?\.?\s*)?([a-zåäö]+)\b/);
    if (r5 && SV_NUM[r5[1]] !== undefined && SV_NUM[r5[2]] !== undefined) {
      dueTime = `${pad(SV_NUM[r5[1]])}:00`;
      endTime = `${pad(SV_NUM[r5[2]])}:00`;
    }
  }
  // "klockan tretton till fjorton"
  if (!dueTime) {
    const r6 = s.match(/\bkl(?:ockan)?\.?\s*([a-zåäö]+)\s+(?:till|t\.?o\.?m)\s+([a-zåäö]+)\b/);
    if (r6 && SV_NUM[r6[1]] !== undefined && SV_NUM[r6[2]] !== undefined) {
      dueTime = `${pad(SV_NUM[r6[1]])}:00`;
      endTime = `${pad(SV_NUM[r6[2]])}:00`;
    }
  }
  // Enskild tid om inget intervall
  if (!dueTime) {
    const t1 = s.match(/\bkl(?:ockan)?\.?\s*(\d{1,2})[:.](\d{2})\b/);
    if (t1) dueTime = `${pad(+t1[1])}:${t1[2]}`;
    if (!dueTime) {
      const t2 = s.match(/\bkl(?:ockan)?\.?\s*(\d{1,2})\b/);
      if (t2) dueTime = `${pad(+t2[1])}:00`;
    }
    if (!dueTime) {
      const t3 = s.match(/\bkl(?:ockan)?\.?\s*([a-zåäö]+)\b/);
      if (t3 && SV_NUM[t3[1]] !== undefined) dueTime = `${pad(SV_NUM[t3[1]])}:00`;
    }
    if (!dueTime) {
      const halv = s.match(/\bhalv\s+([a-zåäö]+)\b/);
      if (halv && SV_NUM[halv[1]] !== undefined) {
        const h = SV_NUM[halv[1]] - 1;
        dueTime = `${pad((h+24)%24)}:30`;
      }
    }
  }

  // ------- Återkommande -------
  let recurrence = null;
  if (/\bvarje år\b|\bårligen\b|\bårlig\b/.test(s)) recurrence = "yearly";
  else if (/\bvarje (månad|månaden)\b|\bmånatlig/.test(s)) recurrence = "monthly";
  else if (/\bvarje vecka(n)?\b|\bveckovis\b/.test(s)) recurrence = "weekly";
  else if (/\bvarje dag\b|\bdagligen\b/.test(s)) recurrence = "daily";

  // ------- Prioritet -------
  let priority = "normal";
  if (/\b(bråttom|akut|brådskande|asap|viktigt)\b/.test(s)) priority = "hög";

  // ------- Person -------
  let person = null;
  const people = (state.settings.people || []);
  for (const p of people) {
    const re = new RegExp(`\\b(för |till |åt )?${p.toLowerCase()}\\b`);
    if (re.test(s)) { person = p; break; }
  }

  // ------- Kategori -------
  let category = guessCategory(s) || "fritid";
  if (/\b(födelsedag|fyller)\b/.test(s)) {
    category = "fodelsedagar";
    if (!recurrence) recurrence = "yearly";
  }

  // ------- Titel: rensa bort triggerord, datum, tid -------
  let title = cleanTitle(orig);
  // Om kvarvarande är extremt kort (mindre än 2 tecken), använd hela
  if (title.length < 2) title = orig.trim();

  // ------- Listdetektering -------
  const items = splitIntoItems(title, category);

  // Returnera alltid array — anroparen hanterar 1 eller flera
  return items.map(it => ({
    title: capFirst(it.title),
    category: it.category || category,
    dueDate, dueTime, endTime, recurrence,
    priority, person,
    notes: "",
  }));
}

function cleanTitle(text) {
  let s = " " + text + " ";
  // Triggerord i början
  s = s.replace(/^\s*(jeeves[, ]+)?/i, "");
  s = s.replace(/^\s*(påminn mig (om )?att\s+|påminn mig (om |att )\s*|kom ihåg (att )?\s*|lägg till (att )?\s*|skapa (en )?\s*|notera (att )?\s*|jag (behöver|måste|ska)(\s+(idag|imorgon))?\s+(att\s+)?)/i, "");

  // Datum-fraser
  s = s.replace(/\b(idag|i dag|imorgon|i morgon|övermorgon|i övermorgon|igår|i går|nästa vecka|nästa månad|om en vecka|om en månad|om \d+ dagar?)\b/gi, "");
  s = s.replace(/\b(på |nästa |kommande )?(måndag|tisdag|onsdag|torsdag|fredag|lördag|söndag)\b/gi, "");
  s = s.replace(/\b\d{1,2}\s+(januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december)\b/gi, "");
  s = s.replace(/\b(första|andra|tredje|fjärde|femte|sjätte|sjunde|åttonde|nionde|tionde|elfte|tolfte|trettonde|fjortonde|femtonde|sextonde|sjuttonde|artonde|nittonde|tjugonde|tjugoförsta|tjugoandra|tjugotredje|tjugofjärde|tjugofemte|tjugosjätte|tjugosjunde|tjugoåttonde|tjugonionde|trettionde|trettioförsta)\s+(januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december)\b/gi, "");
  s = s.replace(/\b\d{4}-\d{1,2}-\d{1,2}\b/g, "");
  s = s.replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, "");

  // Tids-fraser
  s = s.replace(/\b(mellan|från)\s+(?:kl(?:ockan)?\.?\s*)?\d{1,2}(?:[:.]\d{2})?\s+(?:och|till|t\.?o\.?m|-|–)\s+(?:kl(?:ockan)?\.?\s*)?\d{1,2}(?:[:.]\d{2})?/gi, "");
  s = s.replace(/\bkl(?:ockan)?\.?\s*\d{1,2}(?:[:.]\d{2})?\s+(?:till|t\.?o\.?m)\s+\d{1,2}(?:[:.]\d{2})?/gi, "");
  s = s.replace(/\b\d{1,2}[:.]\d{2}\s*[-–]\s*\d{1,2}[:.]\d{2}\b/g, "");
  s = s.replace(/\bkl(?:ockan)?\.?\s*\d{1,2}(?:[:.]\d{2})?\b/gi, "");
  s = s.replace(/\bkl(?:ockan)?\.?\s*[a-zåäö]+\b/gi, "");
  s = s.replace(/\bhalv\s+[a-zåäö]+\b/gi, "");

  // Återkommande-fraser
  s = s.replace(/\bvarje (år|månad|månaden|vecka|veckan|dag)\b/gi, "");
  s = s.replace(/\b(årligen|månatligen|veckovis|dagligen|årlig|månatlig)\b/gi, "");

  // Prioritets-fraser och hjälpverb (kan stå var som helst i Sv. ordföljd)
  s = s.replace(/\b(bråttom|akut|brådskande|asap|snabbt|viktigt)\b/gi, "");
  s = s.replace(/\b(jag|du)\s+(måste|behöver|ska|borde|vill)\b/gi, "");
  s = s.replace(/\b(måste|behöver|ska|borde|vill)\s+(jag|du)\b/gi, "");
  s = s.replace(/\b(jag|du)\b/gi, "");

  // Person-prefix "för X", "till X", "åt X" — om personen är i settings
  const people = (state.settings && state.settings.people) || [];
  for (const p of people) {
    s = s.replace(new RegExp(`\\b(för|till|åt)\\s+${p}\\b`, "gi"), "");
  }

  // Mjuka rester: dubbla mellanslag, komma-svans, "att" i början
  s = s.replace(/\s+/g, " ").trim();
  s = s.replace(/^[,\s]+|[,\s]+$/g, "");
  s = s.replace(/^(att|och)\s+/i, "");
  return s;
}

function splitIntoItems(title, defaultCategory) {
  // Plocka leader för listor (handla, köp, städa, tvätta, ringa, betala, hämta)
  // Återanvänds som verb-prefix om vi splittar listan
  const leaders = ["handla", "köpa", "köp", "skaffa", "städa", "tvätta", "diska", "fixa", "ringa", "betala", "hämta", "beställ", "beställa", "boka"];
  let leader = "";
  let body = title;
  for (const ld of leaders) {
    const m = title.match(new RegExp(`^${ld}\\s+(.+)`, "i"));
    if (m) { leader = ld; body = m[1]; break; }
  }
  // Splitta på komma och " och "
  const raw = body.split(/,\s*|\s+och\s+/i).map(x => x.trim()).filter(Boolean);
  // Använd inte splittning för 1 element
  if (raw.length < 2) return [{ title: title, category: defaultCategory }];
  // Bestäm kategori per del — använd default om inget annat hittas
  return raw.map(part => {
    // För "handla X" kan vi behålla bara "X", men för "ringa Anna" behåller vi "ringa Anna"
    // Heuristik: shopping-leaders (handla/köp/skaffa/beställ/hämta) — släng leader.
    // Verb-leaders (städa/tvätta/diska/fixa/ringa/betala/boka) — sätt tillbaka leader.
    const shoppingLeaders = ["handla","köpa","köp","skaffa","beställ","beställa","hämta"];
    const isShopping = shoppingLeaders.includes(leader);
    let itemTitle;
    if (!leader) itemTitle = part;
    else if (isShopping) itemTitle = part;
    else itemTitle = `${capFirst(leader)} ${part}`;

    // Kategori per del
    const cat = guessCategory(part) || defaultCategory;
    return { title: itemTitle, category: cat };
  });
}

function capFirst(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }

function guessCategory(text) {
  const s = " " + String(text).toLowerCase() + " ";
  let best = null, bestScore = 0;
  for (const c of CATEGORIES) {
    let score = 0;
    for (const kw of c.keywords) {
      const re = new RegExp(`\\b${kw.replace(/\s+/g, "\\s+")}\\b`);
      if (re.test(s)) score++;
    }
    if (score > bestScore) { best = c.key; bestScore = score; }
  }
  return best;
}

// -----------------------------------------------------------
//  Toast
// -----------------------------------------------------------
let toastTimer = null;
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 2500);
}

// -----------------------------------------------------------
//  Notifikationer
// -----------------------------------------------------------
function enableNotifications() {
  if (!("Notification" in window)) { toast("Webbläsaren stöder inte påminnelser."); return; }
  Notification.requestPermission().then(p => {
    state.settings.notificationsEnabled = (p === "granted");
    save();
    renderSettings();
    if (p === "granted") {
      new Notification("Jeeves", { body: "Påminnelser är aktiverade. Jag säger till när det är dags." });
    }
  });
}
const notifiedToday = new Set();
function notifyTick() {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const now = new Date();
  const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const today = ymd(now);
  // Tidssatta uppgifter idag
  for (const it of expandRange(now, now)) {
    if (it.completed || !it.dueTime) continue;
    if (it.dueTime === hhmm) {
      const k = it.id + ":" + today + ":" + hhmm;
      if (notifiedToday.has(k)) continue;
      notifiedToday.add(k);
      new Notification("Jeeves påminner: " + it.title, {
        body: `${CAT_BY_KEY[it.category].icon} ${CAT_BY_KEY[it.category].name} · ${it.dueTime}`,
      });
    }
  }
  // Daglig sammanfattning kl 07:00
  if (hhmm === "07:00" && !notifiedToday.has("morning:" + today)) {
    notifiedToday.add("morning:" + today);
    const count = expandRange(now, now).filter(t => !t.completed).length;
    new Notification("God morgon!", { body: count ? `Du har ${count} sak${count===1?"":"er"} på dagens lista.` : "Du har en lugn dag framför dig." });
  }
}

// -----------------------------------------------------------
//  Export / import / reset
// -----------------------------------------------------------
function doExport() {
  const blob = new Blob([JSON.stringify({
    tasks: state.tasks, settings: state.settings, exportedAt: new Date().toISOString(),
  }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `jeeves-backup-${ymd(new Date())}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast("Säkerhetskopia nedladdad.");
}
function doImport(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!Array.isArray(data.tasks)) throw new Error("Ogiltig fil.");
      state.tasks = data.tasks;
      if (data.settings) Object.assign(state.settings, data.settings);
      save();
      render();
      toast("Inläst från fil.");
    } catch (e) { toast("Kunde inte läsa filen: " + e.message); }
  };
  reader.readAsText(file);
}
function doReset() {
  if (!confirm("Är du säker? Allt innehåll tas bort.")) return;
  state.tasks = [];
  save();
  render();
  toast("Allt rensat.");
}

// -----------------------------------------------------------
//  Händelser
// -----------------------------------------------------------
function bindEvents() {
  // Navigation
  document.querySelectorAll(".nav-item").forEach(b => {
    b.addEventListener("click", () => {
      const nav = b.dataset.nav;
      const cat = b.dataset.cat;
      if (nav === "list") go("list", { cat });
      else go(nav);
    });
  });
  const logo = document.querySelector(".logo");
  if (logo) logo.addEventListener("click", () => go("dashboard"));

  // Lägg till / röst
  document.getElementById("btnAdd").addEventListener("click", () => openCreate({
    category: state.view === "list" ? state.currentCategory : null,
  }));
  document.getElementById("btnVoice").addEventListener("click", openVoice);
  const fab = document.getElementById("fab");
  if (fab) fab.addEventListener("click", openVoice);

  // Global sökning
  const search = document.getElementById("globalSearch");
  if (search) {
    search.addEventListener("input", () => {
      const q = search.value.trim().toLowerCase();
      if (!q) { renderSidebarCategories(); return; }
      // Filtrera och visa i en provisorisk lista — enklast är att gå till första kategorin med träffar
      // För nu: vi söker bara i listvy
      if (state.view === "list") { renderList(); return; }
    });
    search.addEventListener("keydown", e => {
      if (e.key === "Enter") {
        const q = search.value.trim().toLowerCase();
        if (!q) return;
        // Hitta första task med titel-träff
        const hit = state.tasks.find(t => t.title.toLowerCase().includes(q));
        if (hit) { go("list", { cat: hit.category }); }
      }
    });
  }

  // Modalknappar
  document.getElementById("modalCancel").addEventListener("click", () => hideModal("modal"));
  document.getElementById("modalClose").addEventListener("click", () => hideModal("modal"));
  document.getElementById("modalSave").addEventListener("click", saveModal);
  document.getElementById("modalDelete").addEventListener("click", () => {
    if (state.editingId && confirm("Ta bort den här?")) {
      deleteTask(state.editingId);
      hideModal("modal");
      render();
    }
  });

  // Voice-knappar
  document.getElementById("voiceClose").addEventListener("click", () => hideModal("voiceModal"));
  document.getElementById("voiceCancel").addEventListener("click", () => hideModal("voiceModal"));
  document.getElementById("voiceMic").addEventListener("click", startListening);
  document.getElementById("voiceAccept").addEventListener("click", acceptVoice);

  // Klick på uppgifter
  document.addEventListener("click", e => {
    const li = e.target.closest(".task-list li");
    if (!li) return;
    const id = li.dataset.id;
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "toggle") { toggleComplete(id); render(); }
    else if (act === "edit") openEdit(id);
    else if (act === "delete") {
      if (confirm("Ta bort den här?")) { deleteTask(id); render(); }
    } else {
      openEdit(id);
    }
  });

  // Listans filter och visning
  document.getElementById("listFilter").addEventListener("input", renderList);
  document.getElementById("showCompleted").addEventListener("change", e => {
    state.showCompleted = e.target.checked;
    renderList();
  });

  // Kalenderknappar
  document.querySelectorAll(".seg-btn[data-calview]").forEach(b => {
    b.addEventListener("click", () => { state.calView = b.dataset.calview; renderCalendar(); });
  });
  document.getElementById("calPrev").addEventListener("click", () => calStep(-1));
  document.getElementById("calNext").addEventListener("click", () => calStep(1));
  document.getElementById("calToday").addEventListener("click", () => { state.calCursor = new Date(); renderCalendar(); });

  // Inställningar
  document.getElementById("settingName").addEventListener("change", e => {
    state.settings.name = e.target.value.trim() || "Malin"; save(); render();
  });
  document.getElementById("addPersonBtn").addEventListener("click", () => {
    const input = document.getElementById("newPerson");
    const name = input.value.trim();
    if (!name) return;
    state.settings.people = state.settings.people || [];
    if (!state.settings.people.includes(name)) state.settings.people.push(name);
    input.value = "";
    save(); renderPeople();
  });
  document.getElementById("newPerson").addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); document.getElementById("addPersonBtn").click(); }
  });
  // Butler-bild upload
  const bUpload = document.getElementById("butlerUploadBtn");
  const bFile = document.getElementById("butlerFile");
  const bReset = document.getElementById("butlerResetBtn");
  if (bUpload && bFile) {
    bUpload.addEventListener("click", () => bFile.click());
    bFile.addEventListener("change", e => {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 2_000_000) { toast("Bilden är för stor — max 2 MB, frun."); return; }
      const reader = new FileReader();
      reader.onload = () => {
        state.settings.butlerImage = reader.result;
        save();
        renderButlerPreview();
        toast("Mycket väl. Bilden är installerad.");
      };
      reader.readAsDataURL(f);
    });
  }
  if (bReset) {
    bReset.addEventListener("click", () => {
      state.settings.butlerImage = null;
      save();
      renderButlerPreview();
      toast("Återställt till original, frun.");
    });
  }
  document.getElementById("enableNotifs").addEventListener("click", enableNotifications);
  document.getElementById("exportBtn").addEventListener("click", doExport);
  document.getElementById("importBtn").addEventListener("click", () => document.getElementById("importFile").click());
  document.getElementById("importFile").addEventListener("change", e => {
    if (e.target.files[0]) doImport(e.target.files[0]);
  });
  document.getElementById("resetBtn").addEventListener("click", doReset);

  // Tangentbordsgenvägar
  document.addEventListener("keydown", e => {
    if (e.target.matches("input, textarea, select")) return;
    if (e.ctrlKey && e.key.toLowerCase() === "n") { e.preventDefault(); openCreate(); }
    if (e.ctrlKey && e.key.toLowerCase() === "m") { e.preventDefault(); openVoice(); }
    if (e.key === "Escape") { hideModal("modal"); hideModal("voiceModal"); }
  });

  // Klick utanför modalkort stänger
  document.getElementById("modal").addEventListener("click", e => {
    if (e.target.id === "modal") hideModal("modal");
  });
  document.getElementById("voiceModal").addEventListener("click", e => {
    if (e.target.id === "voiceModal") hideModal("voiceModal");
  });
}

function calStep(dir) {
  const c = state.calCursor;
  if (state.calView === "day")    state.calCursor = addDays(c, dir);
  if (state.calView === "week")   state.calCursor = addDays(c, dir * 7);
  if (state.calView === "month")  state.calCursor = addMonths(c, dir);
  if (state.calView === "year")   state.calCursor = new Date(c.getFullYear() + dir, c.getMonth(), 1);
  renderCalendar();
}

// -----------------------------------------------------------
//  Demodata vid första start
// -----------------------------------------------------------
function seedIfEmpty() {
  if (state.tasks.length) return;
  const today = new Date();
  const examples = [
    { title: "Sannerligen — välkommen, frun. Klicka 🎤 för att tala, eller ✚ för att skriva, så ordnar jag.", category: "fritid", dueDate: ymd(today) },
    { title: "Möte med klient",      category: "arbete",       dueDate: ymd(today),               dueTime: "13:00", endTime: "14:00" },
    { title: "Mjölk",                category: "inkop_affar",  dueDate: ymd(today) },
    { title: "Bröd",                 category: "inkop_affar",  dueDate: ymd(today) },
    { title: "Soppa",                category: "inkop_affar",  dueDate: ymd(today) },
    { title: "Dammsuga",             category: "hushall",      dueDate: ymd(today) },
    { title: "Tvätta",               category: "hushall",      dueDate: ymd(today) },
    { title: "Diska",                category: "hushall",      dueDate: ymd(today) },
    { title: "Annas födelsedag",     category: "fodelsedagar", dueDate: ymd(addDays(today, 14)),  recurrence: "yearly" },
    { title: "Betala elräkningen",   category: "utgifter",     dueDate: ymd(addDays(today, 5)),   notes: "ca 1200 kr", priority: "hög" },
    { title: "Yoga",                 category: "traning_paus", dueDate: ymd(addDays(today, 1)),   dueTime: "18:00", endTime: "19:00", recurrence: "weekly" },
    { title: "Utvecklingssamtal",    category: "skola",        dueDate: ymd(addDays(today, 7)),   dueTime: "16:30", endTime: "17:00" },
  ];
  examples.forEach(addTask);
}

// -----------------------------------------------------------
//  Start
// -----------------------------------------------------------
function init() {
  load();
  seedIfEmpty();
  bindEvents();
  render();
  tickClock();
  setInterval(tickClock, 1000 * 30);
  setInterval(notifyTick, 1000 * 30);
}

document.addEventListener("DOMContentLoaded", init);
