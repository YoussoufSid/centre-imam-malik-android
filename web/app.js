// Centre Imam Malik — web admin dashboard (same Firestore data as the Android app).
import { startFrench } from "./i18n.js?v=40";
import { followTotals, normAr, parseNamePairs, matchFrenchNames, LOG_REV, AR_MONTHS, monthName, shiftMonth, academicMonths, yearLabel, studentNumber, staffNumber, SURAHS, LOG_NEW, GRADES, dParse, dKey, dAdd, dm, TERM_NAMES, academicStart, defaultTerms, DEFAULT_OFF, WEEKDAYS, isoDow, isSchoolDay, schoolDays, termIndexAt, eventsOn, upcomingEvents, ayat, gradeScore, gradeFromScore, logOrder, summarizeMemo, nextPosition, plainNum, periodRange as _periodRange, shiftPeriod as _shiftPeriod, isMonthDue as _isMonthDue, feeArrears as _feeArrears } from "./logic.js?v=40";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, collection, doc, onSnapshot, setDoc, deleteDoc, addDoc, writeBatch,
  getDocs, query, where, limit
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js?v=40";

const WELCOME = "أهلًا وسهلًا بكم في مركز الإمام مالك لتحفيظ القرآن الكريم والدراسات الإسلامية";
const HADITH = "«خيرُكم مَن تعلَّم القرآنَ وعلَّمه»";
const DUA = "اللهم اجزِ مؤسِّس هذا المركز الحاج بانيما يارا خيرَ الجزاء، واجعل هذا العمل في ميزان حسناته، " +
  "واغفر له ولوالديه، ولجميع المسلمين والمسلمات، الأحياء منهم والأموات. آمين";
const DEFAULT_PHONE = "+223 77 19 53 53";
const DEFAULT_NAME = "مركز الإمام مالك لتحفيظ القرآن الكريم والدراسات الإسلامية";
const EXPENSE_CATEGORIES = ["رواتب المعلمين", "الإيجار", "الكهرباء والماء", "المصاحف والكتب", "الأدوات واللوازم", "الصيانة", "النقل", "مصروفات يومية", "أخرى"];

// ---------------------------------------------------------------- helpers
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const currentMonth = () => today().slice(0, 7);
// Left-to-right isolate so "1 520 000" is not shown as "000 520 1" inside Arabic text.
const num = (n) => "\u2066" + Number(n || 0).toLocaleString("en-US").replace(/,/g, " ") + "\u2069";
// "+30 000" / "−20 000": sign kept on the left of the number inside Arabic text.
const signed = (n) => n === 0 ? "0" : "\u2066" + (n > 0 ? "+" : "−") + Number(Math.abs(n)).toLocaleString("en-US").replace(/,/g, " ") + "\u2069";
const money = (n) => `${num(n)} ${state.settings.currency || "فرنك"}`;
// Card amount: big number on one line, small currency label.
const amt = (n) => `${num(n)}<span class="cur">${esc(state.settings.currency || "فرنك")}</span>`;
const ACTIVE = "نشط";
/** Interface language: "ar" (default) or "fr" (saved on this device; the page reloads when it changes). */
const LANG = localStorage.getItem("lang") === "fr" ? "fr" : "ar";
const LOCALE = LANG === "fr" ? "fr-FR" : "ar";
const HIJRI_LOCALE = LANG === "fr" ? "fr-FR-u-ca-islamic-umalqura-nu-latn" : "ar-SA-u-ca-islamic-umalqura-nu-latn";
const toggleLang = () => { localStorage.setItem("lang", LANG === "fr" ? "ar" : "fr"); location.reload(); };
/** Photos are stored as JPEG data URLs made by the app. Anything else (a tampered record) is ignored, so a record can never inject markup. */
const safePhoto = (p) => (typeof p === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]{20,}$/.test(p) ? p : "");

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.remove("hidden");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.add("hidden"), 3500);
}
function openModal(html, onMount) {
  $("#modal-box").innerHTML = html; $("#modal").classList.remove("hidden");
  $("#modal").onclick = (e) => { if (e.target.id === "modal") closeModal(); };
  onMount?.($("#modal-box"));
}
function closeModal() { $("#modal").classList.add("hidden"); $("#modal-box").innerHTML = ""; }
function confirmBox(text, onYes, yes = "حذف") {
  openModal(`<h3>تأكيد</h3><p>${esc(text)}</p><div class="modal-actions">
    <button class="btn danger" id="yes">${esc(yes)}</button><button class="btn outline" id="no">إلغاء</button></div>`, (b) => {
    b.querySelector("#yes").onclick = () => { closeModal(); onYes(); };
    b.querySelector("#no").onclick = closeModal;
  });
}
const fail = (e) => toast(String(e?.message || e).includes("permission") ? "ليست لديك صلاحية لتنفيذ هذا الإجراء" : "حدث خطأ: " + (e?.message || e));

// ---------------------------------------------------------------- setup check
if (String(firebaseConfig.apiKey).startsWith("PASTE")) {
  $("#app").innerHTML = `<div class="setup"><h2 style="color:var(--green)">إعداد لوحة الإدارة</h2>
  <p>لتعمل اللوحة يجب إضافة إعدادات تطبيق الويب من Firebase مرة واحدة:</p>
  <ol><li>Firebase Console ← ⚙️ Project settings ← General ← <b>Add app</b> ← أيقونة الويب <code>&lt;/&gt;</code>.</li>
  <li>اكتب اسمًا (مثل <code>centre-web</code>) ثم <b>Register app</b>، وانسخ قيمتي <code>apiKey</code> و<code>appId</code>.</li>
  <li>ضعهما في الملف <code>web/firebase-config.js</code>.</li>
  <li>Authentication ← Settings ← <b>Authorized domains</b> ← أضف نطاق الموقع.</li></ol></div>`;
  throw new Error("firebase config missing");
}

const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
const db = initializeFirestore(fb, { localCache: persistentLocalCache() });

// ---------------------------------------------------------------- state
const state = {
  user: null, profile: null, settings: { name: DEFAULT_NAME, currency: "فرنك", phone: DEFAULT_PHONE },
  students: [], halaqat: [], payments: [], expenses: [], staff: [], payroll: [], unsub: [], loaded: false,
  calendars: {},
  follow: { mode: "day", month: currentMonth(), mdocs: null, mkey: null, date: today(), group: "", boarding: "", key: null, marks: {}, quran: new Set() },
  memo: { period: "WEEK", anchor: today(), group: "", key: null, logs: null, loading: null },
  filters: { q: "", group: "", boarding: "", feeMonth: currentMonth(), expMonth: currentMonth(), year: currentMonth(), payMonth: currentMonth() }
};
// The administration is whoever has role "admin" in their users document (no e-mail is written in the code).
const isAdmin = () => state.profile?.role === "admin";
const isStaff = () => isAdmin() || state.profile?.role === "teacher";
const groups = () => [...new Set([...state.halaqat.map((h) => h.name), ...state.students.map((s) => s.group)].filter(Boolean))].sort();

function audit(action, details) {
  if (!isStaff()) return;
  addDoc(collection(db, "auditLog"), {
    action, details, by: state.profile?.name || state.user?.email || "", byUid: state.user?.uid || "", at: new Date()
  }).catch(() => {});
}

function listen() {
  state.unsub.forEach((u) => u()); state.unsub = [];
  const sub = (ref, fn) => state.unsub.push(onSnapshot(ref, fn, fail));
  sub(collection(db, "settings"), (q) => { q.docs.filter((d) => d.id.startsWith("calendar_")).forEach((d) => {
    state.calendars[+d.id.slice(9)] = { terms: d.data().terms || [], events: d.data().events || [], offDays: d.data().offDays }; }); render(); });
  sub(doc(db, "settings", "centre"), (s) => { if (s.exists()) { state.settings = { name: DEFAULT_NAME, currency: "فرنك", ...s.data() };
    if (!state.settings.phone) state.settings.phone = DEFAULT_PHONE; } render(); });
  sub(collection(db, "students"), (q) => {
    state.students = q.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name || "").localeCompare(b.name || "", "ar"));
    state.loaded = true; render();
  });
  sub(collection(db, "halaqat"), (q) => { state.halaqat = q.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.name.localeCompare(b.name, "ar")); render(); });
  if (isAdmin()) {
    sub(collection(db, "payments"), (q) => { state.payments = q.docs.map((d) => ({ id: d.id, type: "monthly", ...d.data() })); render(); });
    sub(collection(db, "expenses"), (q) => { state.expenses = q.docs.map((d) => ({ id: d.id, ...d.data() })); render(); });
    sub(collection(db, "teachers"), (q) => { state.staff = q.docs.map((d) => ({ id: d.id, category: "مدرس", status: ACTIVE, ...d.data() }))
      .sort((a, b) => (a.name || "").localeCompare(b.name || "", "ar")); render(); });
    sub(collection(db, "payroll"), (q) => { state.payroll = q.docs.map((d) => ({ id: d.id, ...d.data() })); render(); });
  }
}

/** Self-heal for accounts created before roles were stored: if the server lets this account read the admin-only audit log,
 *  it is the administration, so its role is saved in its users document. Others get "permission denied" and nothing changes. */
let healTried = false;
function healAdminRole(uid) {
  if (healTried) return; healTried = true;
  getDocs(query(collection(db, "auditLog"), limit(1))).then(() => setDoc(doc(db, "users", uid), { role: "admin" }, { merge: true })).catch(() => {});
}
onAuthStateChanged(auth, (u) => {
  state.user = u; state.profile = null;
  if (!u) { state.unsub.forEach((x) => x()); renderLogin(); return; }
  onSnapshot(doc(db, "users", u.uid), (s) => {
    const first = state.profile === null;
    state.profile = s.exists() ? s.data() : { role: "student" };
    if (!isStaff()) healAdminRole(u.uid);
    if (!isStaff()) { $("#app").innerHTML = `<div class="center"><h2>هذه اللوحة للإدارة والمعلمين</h2>
      <p class="muted">حسابك (${esc(u.email)}) لا يملك صلاحية الدخول. يمكنك استخدام تطبيق الهاتف.</p>
      <button class="btn" id="lo">تسجيل الخروج</button></div>`; $("#lo").onclick = () => signOut(auth); return; }
    if (first) listen();
    render();
  }, fail);
});

// ---------------------------------------------------------------- login
function renderLogin() {
  $("#app").innerHTML = `<div class="login-page">
    <section class="login-hero">
      <div class="kb" style="background-image:url(building.jpg)"></div><div class="kb-shade"></div>
      <div class="login-hero-text">
        <img src="logo.png" alt="" class="hero-logo">
        <div class="slides">
          <div class="slide active"><h1>${WELCOME}</h1><p class="slide-sub">بسم الله الرحمن الرحيم</p></div>
          <div class="slide"><h1 class="ayah">﴿وَلَقَدْ يَسَّرْنَا الْقُرْآنَ لِلذِّكْرِ فَهَلْ مِن مُّدَّكِرٍ﴾</h1><p class="hadith">${HADITH}</p></div>
          <div class="slide"><div class="dua">🤲 ${DUA}</div></div>
          <div class="slide"><h1>حلقات تحفيظ القرآن الكريم والدراسات الإسلامية</h1>
            <p class="slide-sub">📍 داودابوغو، باماكو • 🕌 تعليم كتاب الله لأبنائنا وبناتنا</p></div>
        </div>
        <div class="dots">${[0, 1, 2, 3].map((i) => `<button class="dot ${i ? "" : "on"}" data-i="${i}" aria-label="الشريحة ${i + 1}"></button>`).join("")}</div>
      </div>
    </section>
    <section class="login-side"><div class="login">
      <img src="logo.png" alt=""><h2>مركز الإمام مالك</h2>
      <div class="muted">لوحة الإدارة — داودابوغو، باماكو</div>
      <label>البريد الإلكتروني</label><input id="em" type="email" dir="ltr" autocomplete="username">
      <label>كلمة المرور</label><div style="position:relative"><input id="pw" type="password" dir="ltr" autocomplete="current-password" style="padding-left:44px">
      <button type="button" id="eye" title="إظهار كلمة المرور" style="position:absolute;left:6px;top:50%;transform:translateY(-50%);border:0;background:none;font-size:18px">👁</button></div>
      <button class="btn" id="go">تسجيل الدخول</button>
      <div style="margin-top:10px"><a href="#" id="reset">نسيت كلمة المرور؟</a></div><div class="error" id="err"></div>
      <div class="login-foot notr">بسم الله الرحمن الرحيم</div>
      <button class="lang-pill notr" id="langLogin" type="button">${LANG === "fr" ? "العربية" : "Français"}</button>
    </div></section></div>`;
  // Rotating welcome slides
  clearInterval(state.slideTimer);
  let idx = 0;
  const show = (i) => {
    idx = (i + 4) % 4;
    document.querySelectorAll(".slide").forEach((el, k) => el.classList.toggle("active", k === idx));
    document.querySelectorAll(".dot").forEach((el, k) => el.classList.toggle("on", k === idx));
  };
  document.querySelectorAll(".dot").forEach((d) => d.onclick = () => { show(+d.dataset.i); clearInterval(state.slideTimer);
    state.slideTimer = setInterval(() => show(idx + 1), 6500); });
  state.slideTimer = setInterval(() => { if (!document.querySelector(".slides")) return clearInterval(state.slideTimer); show(idx + 1); }, 6500);
  $("#eye").onclick = () => { const p = $("#pw"); p.type = p.type === "password" ? "text" : "password"; p.focus(); };
  const go = () => {
    if (!$("#em").value.trim()) { $("#err").textContent = "اكتب البريد الإلكتروني"; return; }
    if (!$("#pw").value) { $("#err").textContent = "اكتب كلمة المرور"; return; }
    $("#err").textContent = "";
    signInWithEmailAndPassword(auth, $("#em").value.trim(), $("#pw").value).catch((e) => {
      const c = e?.code || "";
      $("#err").textContent = c.includes("network") ? "لا يوجد اتصال بالإنترنت"
        : c.includes("too-many-requests") ? "محاولات كثيرة؛ انتظر قليلًا أو استعمل «نسيت كلمة المرور»"
        : c.includes("credential") || c.includes("password") || c.includes("user-not-found") ? "البريد أو كلمة المرور غير صحيحة (تحقق من لغة لوحة المفاتيح)"
        : "تعذّر الدخول: " + c;
    });
  };
  $("#langLogin").onclick = toggleLang;
  $("#go").onclick = go; $("#pw").onkeydown = (e) => { if (e.key === "Enter") go(); };  // must not return false: that would block typing
  $("#reset").onclick = (e) => { e.preventDefault(); const em = $("#em").value.trim();
    if (!em) { $("#err").textContent = "اكتب البريد أولًا"; return; }
    sendPasswordResetEmail(auth, em).then(() => toast("أُرسل رابط الاستعادة إلى بريدك")).catch(fail); };
}

// ---------------------------------------------------------------- shell
// [route, icon, label, adminOnly, section]
const NAV = [
  ["home", "🏠", "الرئيسية", false, ""],
  ["students", "👥", "الطلاب", false, "التعليم"], ["halaqat", "🕌", "الحلقات", false, "التعليم"], ["quran", "📖", "الحفظ والمراجعة", false, "التعليم"], ["follow", "✅", "المتابعة اليومية", false, "التعليم"], ["calendar", "📅", "التقويم الدراسي", false, "التعليم"],
  ["fees", "💰", "الرسوم الشهرية", true, "المالية"], ["registration", "📝", "رسوم التسجيل", true, "المالية"],
  ["expenses", "🧾", "المصروفات", true, "المالية"], ["summary", "📊", "الملخص المالي", true, "المالية"], ["report", "📄", "البيانات المالية الشهرية", true, "المالية"],
  ["staff", "👨‍🏫", "الموظفون", true, "الموظفون"], ["payroll", "💵", "الرواتب", true, "الموظفون"],
  ["guide", "📘", "دليل الاستعمال", false, "التطبيق"], ["settings", "⚙️", "إعدادات المركز", true, "التطبيق"], ["phone", "📱", "تطبيق الهاتف", false, "التطبيق"]
];
const APK_URL = "https://github.com/YoussoufSid/centre-imam-malik-android/releases/latest/download/centre-imam-malik.apk";
const SITE_URL = "https://youssoufsid.github.io/centre-imam-malik-android/";
function navCount(r) {
  const act = (l) => l.filter((x) => (x.status || ACTIVE) === ACTIVE).length;
  if (r === "students") return act(state.students);
  if (r === "halaqat") return groups().length;
  if (r === "staff") return act(state.staff);
  return null;
}
function navHtml(active) {
  let last = null;
  return NAV.filter((n) => !n[3] || isAdmin()).map((n) => {
    const head = n[4] && n[4] !== last ? `<div class="nav-sec">${n[4]}</div>` : ""; last = n[4];
    const cnt = navCount(n[0]);
    return `${head}<a href="#/${n[0]}" class="${n[0] === active ? "active" : ""}"><span class="ico">${n[1]}</span>${n[2]}${cnt != null ? `<span class="cnt">${cnt}</span>` : ""}</a>`;
  }).join("");
}
window.addEventListener("hashchange", () => { state.menuOpen = false; render(); });
window.addEventListener("online", () => { toast("✅ عاد الاتصال بالإنترنت — تُرسل التغييرات الآن"); render(); });
window.addEventListener("offline", () => { toast("📴 انقطع الإنترنت — يمكنك متابعة العمل"); render(); });

// ---------------------------------------------------------------- automatic update
// Every published version bumps "app.js?v=N" in index.html. The page checks it on open, every 3 minutes and
// when the window comes back to the front. When a newer version exists it reloads by itself as soon as nobody
// is working (no form or window open, nothing being typed); until then a bar shows and it retries every 5 seconds.
const MY_VERSION = new URL(import.meta.url).searchParams.get("v");
let updateWaiting = false;
const busyNow = () => {
  const el = document.activeElement;
  const typing = el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== "checkbox" && (el.value || "").length > 0;
  return !$("#modal").classList.contains("hidden") || document.body.classList.contains("cert-mode") || typing;
};
function waitForIdleThenReload() {
  if (updateWaiting) return; updateWaiting = true;
  let bar = $("#updbar");
  if (!bar) { bar = document.createElement("div"); bar.id = "updbar"; document.body.appendChild(bar); }
  bar.innerHTML = `🔄 يتوفر تحديث جديد للموقع <button class="btn small gold" id="updnow">تحديث الآن</button>`;
  $("#updnow").onclick = () => location.reload();
  const tick = () => { if (!busyNow()) { bar.textContent = "🔄 جارٍ تحديث الموقع…"; setTimeout(() => location.reload(), 400); } else setTimeout(tick, 5000); };
  setTimeout(tick, 1500);
}
async function checkForUpdate() {
  if (updateWaiting) return;
  try {
    navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
    const html = await (await fetch("index.html?u=" + Date.now(), { cache: "no-store" })).text();
    const v = (/app\.js\?v=(\d+)/.exec(html) || [])[1];
    if (!v || !MY_VERSION || v === MY_VERSION) return;
    waitForIdleThenReload();
  } catch { /* offline: try again later */ }
}
checkForUpdate();
setInterval(checkForUpdate, 3 * 60 * 1000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkForUpdate(); });
window.addEventListener("focus", checkForUpdate);
// A new service worker took control (installed desktop app): load the new files as soon as it is idle.
navigator.serviceWorker?.addEventListener("controllerchange", () => { if (MY_VERSION) checkForUpdate(); });
const dark = () => localStorage.getItem("theme") === "dark";
const applyTheme = () => document.body.classList.toggle("dark", dark());
applyTheme();
const route = () => (location.hash.replace("#/", "") || "home");

function render() {
  if (!state.user || !state.profile || !isStaff()) return;
  const r = route();
  const views = { home: viewHome, students: viewStudents, halaqat: viewHalaqat, fees: viewFees, registration: viewRegistration, expenses: viewExpenses, summary: viewSummary, staff: viewStaff, payroll: viewPayroll, phone: viewPhone, report: viewReport, settings: viewSettings, quran: viewQuran, follow: viewFollow, calendar: viewCalendar, guide: viewGuide };
  const allowed = NAV.find((n) => n[0] === r && (!n[3] || isAdmin())) ? r : "home";
  const focus = document.activeElement?.id; const caret = document.activeElement?.selectionStart;
  const title = NAV.find((n) => n[0] === allowed);
  // bottom bar: home, students, [big central action], halaqat, more (drawer)
  const bnavMain = isAdmin() ? ["fees", "💰", "دفع"] : ["quran", "📖", "الحفظ"];
  const bnavL = [["home", "🏠", "الرئيسية"], ["students", "👥", "الطلاب"]], bnavR = [["halaqat", "🕌", "الحلقات"]];
  $("#app").innerHTML = `<div class="layout${state.menuOpen ? " menu-open" : ""}">
    <header class="mbar"><img src="logo.png" alt=""><div class="mbar-t"><b>${allowed === "home" ? "مركز الإمام مالك" : title[2]}</b>
        <small>إدارة المركز · ${yearLabel(currentMonth())}</small></div>
      <button id="langBtn" class="round notr" aria-label="Langue / اللغة">${LANG === "fr" ? "ع" : "FR"}</button>
      <span class="net-dot ${navigator.onLine ? "on" : "off"}" title="${navigator.onLine ? "متصل" : "بدون إنترنت"}"></span>
      <button id="searchBtn" class="round" aria-label="بحث">🔍</button>
      <button id="theme2" class="round" aria-label="الوضع الليلي">${dark() ? "☀️" : "🌙"}</button></header>
    <div class="backdrop" id="backdrop"></div>
    <aside class="side">
      <div class="brand"><img src="logo.png" alt=""><div><b>${esc(state.settings.name || DEFAULT_NAME)}</b>
        <div class="brand-sub">لوحة إدارة المركز <span class="flag-ml"><i></i><i></i><i></i></span></div></div></div>
      <nav>${navHtml(allowed)}</nav>
      <div class="user"><b>${esc(state.profile?.name || state.user.email)}</b><div class="role">${isAdmin() ? "👑 الإدارة — صلاحية كاملة" : "📖 معلم"}</div>
      <button id="langSide" class="side-btn notr">🌐 ${LANG === "fr" ? "العربية" : "Français"}</button>
      <button id="refreshApp" class="side-btn">🔄 تحديث التطبيق</button>
      <button id="theme" class="side-btn">${dark() ? "☀️ الوضع النهاري" : "🌙 الوضع الليلي"}</button>
      <button id="logout" class="side-btn danger-soft">↩ تسجيل الخروج</button></div></aside>
    <main><button id="langTop" class="lang-float notr no-print" type="button" aria-label="Langue / اللغة">🌐 ${LANG === "fr" ? "العربية" : "Français"}</button>
      <div class="print-head"><img src="logo.png" alt=""><h3>${esc(state.settings.name || DEFAULT_NAME)}</h3>
      <div>${esc(contactLine())}</div></div>${navigator.onLine ? "" : '<div class="offline-bar">📴 بدون إنترنت — تعمل بالبيانات المحفوظة على الجهاز، وتُرسل التغييرات وحدها عند عودة الاتصال</div>'}
      ${state.loaded ? views[allowed]() : '<div class="center muted">جارٍ تحميل البيانات…</div>'}</main>
    <nav class="bnav">${bnavL.map(([r, i, t]) => `<a href="#/${r}" class="${allowed === r ? "on" : ""}"><span>${i}</span>${t}</a>`).join("")}
      <a href="#/${bnavMain[0]}" class="bnav-main"><span>${bnavMain[1]}</span>${bnavMain[2]}</a>
      ${bnavR.map(([r, i, t]) => `<a href="#/${r}" class="${allowed === r ? "on" : ""}"><span>${i}</span>${t}</a>`).join("")}
      <a href="javascript:void 0" id="moreBtn" class="${state.menuOpen ? "on" : ""}"><span>☰</span>الإدارة</a></nav></div>`;
  ["#theme", "#theme2"].forEach((id) => { $(id).onclick = () => { localStorage.setItem("theme", dark() ? "light" : "dark"); applyTheme(); render(); }; });
  $("#langBtn").onclick = toggleLang; $("#langSide").onclick = toggleLang; $("#langTop").onclick = toggleLang;
  $("#searchBtn").onclick = () => { location.hash = "#/students"; setTimeout(() => $("#fq")?.focus(), 200); };
  $("#moreBtn").onclick = () => { state.menuOpen = !state.menuOpen; render(); };
  $("#backdrop").onclick = () => { state.menuOpen = false; render(); };
  $("#refreshApp").onclick = () => { toast("جارٍ تحديث التطبيق…"); navigator.serviceWorker?.getRegistration().then((r) => r?.update()).finally(() => setTimeout(() => location.reload(), 600)); };
  if (!state.welcomed && !sessionStorage.getItem("welcomed")) { state.welcomed = true; showWelcome(); }
  document.querySelectorAll(".side nav a").forEach((a) => a.addEventListener("click", () => { state.menuOpen = false; }));
  $("#logout").onclick = () => confirmBox("هل تريد تسجيل الخروج؟", () => signOut(auth), "خروج");
  const h = document.querySelector("main > h1"); if (h) h.dataset.ico = title[1];
  bind[allowed]?.();
  if (focus && document.getElementById(focus)) { const el = document.getElementById(focus); el.focus(); try { el.setSelectionRange(caret, caret); } catch {} }
}
const bind = {};
const BOARDING = [["داخلي", "يبقى في المركز طوال الوقت"], ["شبه داخلي", "من الصباح إلى المساء ويتغدّى في المركز"],
  ["غير داخلي", "يأتي صباحًا، يعود للغداء، ثم يرجع مساءً"], ["نصف يومي", "يأتي صباحًا فقط أو مساءً فقط"]];
const filterStudents = (list) => list.filter((s) => (!state.filters.boarding || s.boarding === state.filters.boarding) &&
  (!state.filters.q || (s.name || "").includes(state.filters.q.trim()) || (s.nameFr || "").toLowerCase().includes(state.filters.q.trim().toLowerCase()) || (s.phone || "").includes(state.filters.q.trim())) &&
  (!state.filters.group || (state.filters.group === "-" ? !s.group : s.group === state.filters.group)));
const groupSelect = (id = "fgroup") => `<select id="${id}"><option value="">كل الحلقات</option>${groups().map((g) =>
  `<option ${state.filters.group === g ? "selected" : ""}>${esc(g)}</option>`).join("")}<option value="-" ${state.filters.group === "-" ? "selected" : ""}>بدون حلقة</option></select>`;
const boardingSelect = () => `<select id="fboard"><option value="">كل أنواع الدوام</option>${BOARDING.map(([b]) =>
  `<option value="${b}" ${state.filters.boarding === b ? "selected" : ""}>${b} (${state.students.filter((s) => s.boarding === b).length})</option>`).join("")}</select>`;
function bindFilters() {
  const fb = $("#fboard"); if (fb) fb.onchange = () => { state.filters.boarding = fb.value; render(); };
  const q = $("#fq"); if (q) q.oninput = () => { state.filters.q = q.value; render(); };
  const g = $("#fgroup"); if (g) g.onchange = () => { state.filters.group = g.value; render(); };
}

// ---------------------------------------------------------------- WhatsApp
/** Mali numbers: 8 digits → +223; "00" prefix dropped. Same rule as the phone app. */
function waNumber(phone) {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 8) d = "223" + d;
  return d.length >= 10 ? d : null;
}
/** Guardian phone with a one-tap WhatsApp link (opens the chat with a greeting). */
const guardianPhone = (s) => {
  if (!s.phone) return "";
  const l = waLink(s.phone, `السلام عليكم ورحمة الله وبركاته،\nولي أمر الطالب/ة ${s.name}\n\n${state.settings.name || DEFAULT_NAME}`);
  return l ? `<a class="wa-phone" href="${l}" target="_blank" rel="noopener" title="مراسلة ولي الأمر عبر واتساب">💬 <span dir="ltr">${esc(s.phone)}</span></a>`
    : `<span dir="ltr">${esc(s.phone)}</span>`;
};
const waLink = (phone, text) => { const n = waNumber(phone); return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null; };

// ---------------------------------------------------------------- certificate (printable, Islamic frame)
function printCertificate(s) {
  const h = s.hizbs || 0, khatm = h >= 60;
  const body = khatm ? "قد أتمّ حفظ كتاب الله تعالى كاملًا (ستين حزبًا) بفضل الله وتوفيقه."
    : h === 0 ? "تقديرًا لجهده ومواظبته في حلقات تحفيظ القرآن الكريم."
    : `قد أتمّ حفظ ${h} حزبًا من كتاب الله تعالى${h >= 2 ? ` (≈ ${Math.floor(h / 2)} جزءًا)` : ""}، تقديرًا لجهده ومواظبته.`;
  let hijri = ""; try { hijri = new Date().toLocaleDateString(HIJRI_LOCALE, { day: "numeric", month: "long", year: "numeric" }); } catch {}
  showPrintOverlay(`<div class="cert"><div class="cert-in">
    <span class="corner tl">۞</span><span class="corner tr">۞</span><span class="corner bl">۞</span><span class="corner br">۞</span>
    <img src="logo.png" alt=""><div class="cert-centre">${esc(state.settings.name || DEFAULT_NAME)}</div>
    <div class="cert-title">${khatm ? "شهادة ختم القرآن الكريم" : "شهادة تقدير"}</div>
    <div class="cert-orn">❁ ❁ ❁</div>
    <p>يشهد المركز بأن الطالب/ة</p><div class="cert-name">${esc(s.name)}</div><p class="cert-body">${body}</p>
    <p class="cert-ayah">﴿وَلَقَدْ يَسَّرْنَا الْقُرْآنَ لِلذِّكْرِ فَهَلْ مِن مُّدَّكِرٍ﴾</p>
    <p class="muted">نسأل الله أن يجعله من أهل القرآن الذين هم أهل الله وخاصته.</p>
    <div class="cert-sign"><div>حُرّر بتاريخ \u2066${today()}\u2069${hijri ? `<br>الموافق ${esc(hijri)}` : ""}</div>
      ${s.teacher ? `<div>المعلم<br><b>${esc(s.teacher)}</b><hr></div>` : ""}<div>مدير المركز<br><b>${esc(state.settings.director || "")}</b><hr></div></div>
  </div></div>`);
}

// ---------------------------------------------------------------- student ID cards
/** "s001" → "S001"; generated ids → last 6 characters. Same rule as the phone app. */
const ltrText = (t) => `\u2066${esc(t)}\u2069`;
const CENTRE_FR = "Centre Imam Malik pour la mémorisation du Saint Coran et les études islamiques";
const frDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "") ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : (d || "");
/** Text inside the card's QR code (same as the phone app): readable by any QR scanner, no internet needed. */
const qrText = (s) => `Centre Imam Malik\nN° ${studentNumber(s.id)}\n${s.name}`;
/** QR code as a crisp inline SVG (UTF-8, low error correction to keep it small). */
function qrSvg(text) {
  if (!window.qrcode) return "";
  try {
    window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs["UTF-8"];
    const q = window.qrcode(0, "L"); q.addData(text, "Byte"); q.make();
    const n = q.getModuleCount(); let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 1} ${r + 1}h1v1h-1z`;
    return `<svg class="qr" viewBox="0 0 ${n + 2} ${n + 2}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
  } catch { return ""; }
}
/** Bilingual (Arabic / French) ID card. French text uses a Latin font (class "fr"). */
const fr = (t) => `<span class="fr">${esc(t)}</span>`;
function idCardHtml({ kindAr, kindFr, name, nameFr = "", number, photo, qr, rows, cls = "", bi = false }) {
  const year = yearLabel(currentMonth());
  if (bi) {   // bilingual rows: Arabic (label: value) on the right, French (Label : value) on the opposite side
    const blank = '<span class="blank-fill"></span>';
    const brow = ([arL, frL, arV, frV]) => `<div class="idc-bi"><span class="b-ar">${arL}: <b>${arV || blank}</b></span><span class="b-fr fr">${frL} : <b>${frV === null ? "" : frV || blank}</b></span></div>`;
    return `<div class="idcard bi ${cls}"><div class="idc-head"><img src="logo.png" alt=""><div class="idc-titles"><b>${esc(state.settings.name || DEFAULT_NAME)}</b>
      <em class="fr">${CENTRE_FR}</em><span class="idc-kind">${kindAr} <i class="fr">${kindFr}</i> • ${fr(year)}</span></div></div>
    <div class="idc-body"><div class="idc-info">${rows.map(brow).join("")}</div>
      <div class="idc-side"><div class="idc-photo">${safePhoto(photo) ? `<img src="${safePhoto(photo)}" alt="">` : `<span>الصورة</span>${fr("Photo")}`}</div>
        <div class="idc-no">${fr("N° " + number)}</div>${qrSvg(qr)}</div></div>
    <div class="idc-foot"><div>📍 ${esc(state.settings.address || "داودابوغو، باماكو")} — ${fr("Daoudabougou, Bamako")}</div>
      <div>${[state.settings.phone && fr("☎ " + state.settings.phone), state.settings.email && fr("✉ " + state.settings.email)].filter(Boolean).join(" • ")
        || `العام الدراسي ${fr(year)} • ${fr("Année scolaire " + year)}`}</div></div></div>`;
  }
  const row = ([ar, frLabel, v]) => v ? `<div class="idc-row"><span class="lbl">${ar} <span class="fr">${frLabel}</span></span><span class="val">${v}</span></div>` : "";
  return `<div class="idcard ${cls}"><div class="idc-head"><img src="logo.png" alt=""><div class="idc-titles"><b>${esc(state.settings.name || DEFAULT_NAME)}</b>
      <em class="fr">${CENTRE_FR}</em><span class="idc-kind">${kindAr} <i class="fr">${kindFr}</i> • ${fr(year)}</span></div></div>
    <div class="idc-body"><div class="idc-info">${qrSvg(qr)}<div class="idc-name">${esc(name)}</div>${nameFr ? `<div class="idc-name-fr fr">${esc(nameFr)}</div>` : ""}${rows.map(row).join("")}</div>
      <div class="idc-side"><div class="idc-photo">${safePhoto(photo) ? `<img src="${safePhoto(photo)}" alt="">` : `<span>الصورة</span>${fr("Photo")}`}</div>
        <div class="idc-no">${fr("N° " + number)}</div></div></div>
    <div class="idc-foot"><div>📍 ${esc(state.settings.address || "داودابوغو، باماكو")} — ${fr("Daoudabougou, Bamako")}</div>
      <div>${[state.settings.phone && fr("☎ " + state.settings.phone), state.settings.email && fr("✉ " + state.settings.email)].filter(Boolean).join(" • ")
        || `العام الدراسي ${fr(year)} • ${fr("Année scolaire " + year)}`}</div></div></div>`;
}
const cardHtml = (s) => idCardHtml({ kindAr: "بطاقة طالب", kindFr: "Carte d'élève", name: s.name, number: studentNumber(s.id), photo: s.photo, qr: qrText(s), bi: true,
  rows: [["الاسم", "Nom et prénom", esc(s.name), esc(s.nameFr || "")], ["الحلقة", "Groupe", esc(s.group || ""), null],
    ["المعلم", "Enseignant", esc(s.teacher || ""), null],
    ["الميلاد", "Né(e) le", s.birthDate ? fr(frDate(s.birthDate)) : "", s.birthDate ? fr(frDate(s.birthDate)) : ""],
    ["هاتف الولي", "Tuteur", s.phone ? fr(s.phone) : "", s.phone ? fr(s.phone) : ""],
    ["التسجيل", "Inscription", s.enrollmentDate ? fr(frDate(s.enrollmentDate)) : "", s.enrollmentDate ? fr(frDate(s.enrollmentDate)) : ""]] });
/** Staff card number: "staff_1" → "E001"; generated ids → last 6 characters (same rule as the app). */
const STAFF_FR = { "مدرس": "Enseignant", "إداري": "Administration", "مراقب": "Surveillant", "عامل": "Agent" };
const staffCardHtml = (t) => idCardHtml({ kindAr: "بطاقة موظف", kindFr: "Carte professionnelle", name: t.name, number: staffNumber(t.id), photo: t.photo,
  qr: `Centre Imam Malik\nN° ${staffNumber(t.id)}\n${t.name}`,
  rows: [["الفئة", "Catégorie", `${esc(t.category || "")} ${fr(STAFF_FR[t.category] || "")}`], ["الوظيفة", "Fonction", esc(t.function || "")],
    ["الهاتف", "Téléphone", t.phone ? fr(t.phone) : ""], ["التعيين", "Embauche", t.hireDate ? fr(frDate(t.hireDate)) : ""]] });
function printStaffCards(list) {
  if (!list.length) { toast("لا يوجد موظفون"); return; }
  showPrintOverlay(`<div class="cards-sheet">${list.map(staffCardHtml).join("")}</div>`,
    `${list.length} بطاقة — 10 بطاقات في كل صفحة A4، قصّها على الخطوط`);
}
/** Back of the student card: rules, what to do when found, big QR code. */
const cardBackHtml = (s) => `<div class="idcard back"><div class="idc-head"><img src="logo.png" alt=""><div class="idc-titles"><b>${esc(state.settings.name || DEFAULT_NAME)}</b>
    <em class="fr">${CENTRE_FR}</em></div></div>
  <div class="idc-body"><ul class="idc-rules">
    <li>البطاقة شخصية ولا يجوز إعارتها. ${fr("Carte personnelle, non cessible.")}</li>
    <li>تُعرض عند الدخول والخروج. ${fr("À présenter à l'entrée et à la sortie.")}</li>
    <li>عند ضياعها أبلغ الإدارة فورًا. ${fr("En cas de perte, prévenir l'administration.")}</li>
    <li>إن وجدتَها فاتصل بـ ${state.settings.phone ? fr(state.settings.phone) : "الإدارة"}. ${fr("Si trouvée, appelez.")}</li>
    ${s.boarding ? `<li><b>الدوام: ${esc(s.boarding)}</b></li>` : ""}</ul>
    <div class="idc-side">${qrSvg(qrText(s))}<div class="idc-no">${fr("N° " + studentNumber(s.id))}</div></div></div>
  <div class="idc-foot"><div>${fr("Le directeur")} — المدير ${esc(state.settings.director || "")}</div><div>${esc(state.settings.address || "داودابوغو، باماكو")}</div></div></div>`;
/** Unified exit-permit card (printed by the administration for students allowed to leave the centre). */
const permitHtml = (s) => idCardHtml({ kindAr: "بطاقة إذن الخروج", kindFr: "Autorisation de sortie", name: s.name, number: studentNumber(s.id), photo: s.photo, qr: qrText(s), cls: "permit", bi: true,
  rows: [["الاسم", "Nom et prénom", esc(s.name), esc(s.nameFr || "")], ["الحلقة", "Groupe", esc(s.group || ""), null],
    ["الدوام", "Régime", esc(s.boarding || ""), null],
    ["هاتف الولي", "Tuteur", s.phone ? fr(s.phone) : "", s.phone ? fr(s.phone) : ""],
    ["التاريخ والساعة", "Date et heure", "", ""]] });
const FACES_KEY = "cardFaces";
function printCards(list) {
  if (!list.length) { toast("لا يوجد طلاب"); return; }
  const go = (faces) => { localStorage.setItem(FACES_KEY, faces); closeModal();
    showPrintOverlay(`<div class="cards-sheet ${faces === "2" ? "two" : ""}">${list.map((s) => cardHtml(s) + (faces === "2" ? cardBackHtml(s) : "")).join("")}</div>`,
      faces === "2" ? `${list.length} بطاقة بوجهين — الوجه الأمامي بجانب الخلفي، قصّهما والصقهما ظهرًا لظهر`
        : `${list.length} بطاقة — 10 بطاقات في كل صفحة A4، قصّها على الخطوط`); };
  openModal(`<h3>🪪 بطاقات الطلاب (${list.length})</h3><p class="muted">اختر شكل البطاقة:</p>
    <div class="modal-actions" style="flex-direction:column;align-items:stretch">
    <button class="btn ${localStorage.getItem(FACES_KEY) !== "2" ? "" : "outline"}" id="f1">وجه واحد (الأمامي فقط)</button>
    <button class="btn ${localStorage.getItem(FACES_KEY) === "2" ? "" : "outline"}" id="f2">وجهان (أمامي + خلفي بالقواعد)</button>
    <button class="btn outline" id="cancel">إلغاء</button></div>`, (b) => {
    b.querySelector("#f1").onclick = () => go("1"); b.querySelector("#f2").onclick = () => go("2"); b.querySelector("#cancel").onclick = closeModal; });
}
function printPermits(list) {
  if (!list.length) { toast("لا يوجد طلاب لهم إذن خروج. فعّل «إذن الخروج» في ملف الطالب"); return; }
  showPrintOverlay(`<div class="cards-sheet">${list.map(permitHtml).join("")}</div>`,
    `${list.length} بطاقة إذن خروج موحّدة — 10 بطاقات في كل صفحة A4، قصّها على الخطوط`);
}
/** Full-screen preview with Print / Close; only its content is printed. */
function showPrintOverlay(inner, note = "") {
  const box = document.createElement("div"); box.id = "cert";
  box.innerHTML = `<div class="no-print cert-actions"><button class="btn" id="cprint">🖨️ طباعة</button> <button class="btn outline" id="cclose">إغلاق</button>
    ${note ? `<div class="cert-note">${esc(note)}</div>` : ""}</div>${inner}`;
  document.body.appendChild(box); document.body.classList.add("cert-mode");
  box.querySelector("#cprint").onclick = () => window.print();
  box.querySelector("#cclose").onclick = () => { box.remove(); document.body.classList.remove("cert-mode"); };
}

// ---------------------------------------------------------------- monthly report (admin)
function viewReport() {
  const m = state.filters.reportMonth || currentMonth();
  const sum = (l) => l.reduce((a, x) => a + (x.amount || 0), 0);
  const active = state.students.filter((s) => (s.status || ACTIVE) === ACTIVE);
  const newSt = state.students.filter((s) => (s.enrollmentDate || "").startsWith(m));
  const monthly = state.payments.filter((p) => p.type === "monthly" && p.month === m);
  const reg = state.payments.filter((p) => p.type === "registration" && p.month === m);
  const billable = active.filter((s) => (s.monthlyFee || 0) > 0);
  const paidIds = new Set(monthly.map((p) => p.studentId));
  const unpaid = billable.filter((s) => !paidIds.has(s.id));
  const expected = billable.reduce((a, s) => a + s.monthlyFee, 0);
  const exps = state.expenses.filter((e) => e.month === m);
  const cats = {}; exps.forEach((e) => { cats[e.category] = (cats[e.category] || 0) + (e.amount || 0); });
  const pay = state.payroll.filter((p) => p.month === m);
  const income = sum(monthly) + sum(reg), out = sum(exps);
  const top = active.filter((s) => s.hizbs > 0).sort((a, b) => b.hizbs - a.hizbs).slice(0, 5);
  return `<h1>البيانات المالية الشهرية</h1><div class="sub">${monthName(m)} — ملخص جاهز للطباعة أو الإرسال للإدارة</div>
  <div class="toolbar"><button class="btn outline small" id="pm">◀ الشهر السابق</button><b>${monthName(m)}</b>
    <button class="btn outline small" id="nm">الشهر التالي ▶</button><button class="btn outline no-print" onclick="window.print()">🖨️ طباعة</button></div>
  <div class="cards"><div class="card stat green"><div class="l">الإيرادات</div><div class="v">${amt(income)}</div></div>
    <div class="card stat red"><div class="l">المصروفات</div><div class="v">${amt(out)}</div></div>
    <div class="card stat ${income - out >= 0 ? "green" : "red"}"><div class="l">الرصيد</div><div class="v">${amt(income - out)}</div></div></div>
  <div class="panel"><h3>الطلاب</h3><table><tbody>
    <tr><td>الطلاب النشطون</td><td class="num">${num(active.length)}</td></tr>
    <tr><td>الطلاب / الطالبات</td><td class="num">${num(active.filter((s) => s.gender === "ذكر").length)} / ${num(active.filter((s) => s.gender === "أنثى").length)}</td></tr>
    <tr><td>المسجلون الجدد هذا الشهر</td><td class="num">${num(newSt.length)}</td></tr>
    <tr><td>الحلقات</td><td class="num">${num(groups().length)}</td></tr></tbody></table></div>
  <div class="panel"><h3>الرسوم</h3><table><tbody>
    <tr><td>الرسوم الشهرية المحصّلة</td><td class="num">${money(sum(monthly))}</td></tr>
    <tr><td>المتوقع</td><td class="num">${money(expected)}</td></tr>
    <tr><td>نسبة التحصيل</td><td class="num">${num(expected ? Math.round(sum(monthly) * 100 / expected) : 0)}٪</td></tr>
    <tr><td>دفعوا / لم يدفعوا</td><td class="num">${num(billable.length - unpaid.length)} / <b style="color:var(--red)">${num(unpaid.length)}</b></td></tr>
    <tr><td>رسوم التسجيل</td><td class="num">${money(sum(reg))}</td></tr></tbody></table></div>
  <div class="panel"><h3>المصروفات</h3><table><tbody>
    ${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<tr><td>${esc(c)}</td><td class="num">${money(v)}</td></tr>`).join("") || '<tr><td class="muted">لا مصروفات</td></tr>'}
    </tbody></table>${pay.length ? `<p class="muted">الرواتب: ${num(pay.length)} موظف — المستلم ${money(pay.reduce((a, p) => a + (p.received || 0), 0))}</p>` : ""}</div>
  ${exps.length ? `<div class="panel"><h3>تفاصيل المصروفات (${num(exps.length)})</h3><div class="table-wrap"><table><thead><tr><th>التاريخ</th><th>النوع</th><th>البيان</th><th class="num">المبلغ</th></tr></thead><tbody>
    ${exps.slice().sort((a, b) => (a.date || "").localeCompare(b.date || "")).map((e) => `<tr><td>\u2066${esc(e.date || "")}\u2069</td><td>${esc(e.category || "")}</td><td>${esc(e.note || "")}</td><td class="num">${num(e.amount)}</td></tr>`).join("")}
    </tbody><tfoot><tr><td colspan="3">المجموع</td><td class="num">${num(out)}</td></tr></tfoot></table></div></div>` : ""}
  ${top.length ? `<div class="panel"><h3>لوحة الشرف</h3>${honorList(top)}</div>` : ""}
  ${unpaid.length ? `<div class="panel"><h3>لم يدفعوا رسوم ${monthName(m)} (${num(unpaid.length)})</h3><div class="muted">${unpaid.map((s) => esc(s.name)).join("، ")}</div></div>` : ""}`;
}
bind.report = () => {
  const go = (d) => { state.filters.reportMonth = shiftMonth(state.filters.reportMonth || currentMonth(), d); render(); };
  $("#pm").onclick = () => go(-1); $("#nm").onclick = () => go(1);
};
const honorList = (top) => `<div class="honor">${top.map((s, i) => `<div class="honor-row"><span class="medal">${["🥇", "🥈", "🥉", "🏅", "🏅"][i]}</span>
  <b>${esc(s.name)}</b><span class="muted">${esc(s.group || "")}</span><span class="hz">${num(s.hizbs)} حزبًا</span>
  <div class="bar"><div style="width:${Math.min(100, s.hizbs * 100 / 60)}%"></div></div></div>`).join("")}</div>`;

// ---------------------------------------------------------------- memorization & review follow-up
// Same rules as the phone app (MemoLog.kt): periods, per-student summary, suggested next position.
const PERIODS = [["DAY", "يومي"], ["WEEK", "أسبوعي"], ["MONTH", "شهري"], ["TERM", "فصلي"], ["YEAR", "سنوي"]];
/** Terms of an academic year: the administration's dates, else the four default terms (same rule as the app). */
const termsFor = (st) => { const t = state.calendars[st]?.terms; return t && t.length === 4 ? t : defaultTerms(st); };
const eventsFor = (st) => state.calendars[st]?.events || [];
/** Weekly days off (ISO 1 = Monday … 7 = Sunday); default Friday and Sunday. */
const offDaysFor = (st) => state.calendars[st]?.offDays || DEFAULT_OFF;
const EVENT_TYPES = [["مراجعة", "🔁"], ["اختبارات", "📝"], ["عطلة", "🌴"], ["مناسبة", "📌"]];
const evIcon = (t) => (EVENT_TYPES.find((x) => x[0] === t) || ["", "📌"])[1];
const logText = (l) => `${l.type}: سورة ${esc(l.surah)}${l.fromAyah > 0 ? ` \u2066${l.fromAyah}–${l.toAyah}\u2069` : ""}${l.grade ? " — " + esc(l.grade) : ""}`;

function loadMemo(r) {
  const key = r.from + "|" + r.to; if (state.memo.loading === key) return; state.memo.loading = key;
  getDocs(query(collection(db, "quranLogs"), where("date", ">=", r.from), where("date", "<=", r.to)))
    .then((q) => { state.memo.logs = q.docs.map((d) => ({ id: d.id, ...d.data() })); state.memo.key = key; render(); })
    .catch((e) => { state.memo.loading = null; fail(e); });
}
function viewQuran() {
  const m = state.memo, r = periodRange(m.period, m.anchor), key = r.from + "|" + r.to;
  if (m.key !== key) loadMemo(r);
  const students = state.students.filter((s) => (s.status || ACTIVE) === ACTIVE && (!m.group || s.group === m.group));
  const ids = new Set(students.map((s) => s.id));
  const logs = m.key === key ? (m.logs || []).filter((l) => ids.has(l.studentId)) : [];
  const allG = !m.group, gname = (x) => x.s.group || "بدون حلقة";
  const rows = summarizeMemo(students, logs).sort((a, b) => (allG ? gname(a).localeCompare(gname(b), "ar") : 0) ||
    b.newA - a.newA || (b.newS + b.revS) - (a.newS + a.revS) || a.s.name.localeCompare(b.s.name, "ar"));
  const day = m.period === "DAY";
  // all-halaqat register: one line per halaqa
  const hal = {}; rows.forEach((x) => { const h = hal[gname(x)] = hal[gname(x)] || { n: 0, rec: 0, ses: 0, nA: 0, rA: 0, sc: [] };
    h.n++; if (x.logs.length) h.rec++; h.ses += x.logs.length; h.nA += x.newA; h.rA += x.revA;
    x.logs.forEach((l) => { const g = gradeScore(l.grade); if (g != null) h.sc.push(g); }); });
  const halRows = Object.entries(hal);
  const todayEv = day ? eventsOn(eventsFor(academicStart(m.anchor)), m.anchor) : [];
  const ys = academicStart(r.from), sDays = schoolDays(r.from, r.to < today() ? r.to : today(), offDaysFor(ys), eventsFor(ys).concat(eventsFor(ys + 1)));
  const offToday = day && offDaysFor(ys).includes(isoDow(m.anchor));
  return `<h1>الحفظ والمراجعة</h1><div class="sub">سجل المتابعة اليومي والأسبوعي والشهري والفصلي والسنوي</div>
  <div class="toolbar">${PERIODS.map(([k, t]) => `<button class="btn small ${m.period === k ? "" : "outline"}" data-per="${k}">${t}</button>`).join("")}
    <select id="mg"><option value="">كل الحلقات</option>${groups().map((g) => `<option ${m.group === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select>
    <button class="btn outline no-print" onclick="window.print()">🖨️ طباعة</button></div>
  <div class="toolbar"><button class="btn outline small" id="mp">◀ السابق</button><b>${r.label}</b>
    <button class="btn outline small" id="mn" ${r.to >= today() ? "disabled" : ""}>التالي ▶</button>
    ${m.key !== key ? '<span class="muted">جارٍ التحميل…</span>' : ""}</div>
  <div class="cards"><div class="card stat green"><div class="l">آيات الحفظ</div><div class="v">${num(rows.reduce((a, x) => a + x.newA, 0))}</div></div>
    <div class="card stat"><div class="l">آيات المراجعة</div><div class="v">${num(rows.reduce((a, x) => a + x.revA, 0))}</div></div>
    <div class="card stat"><div class="l">جلسات التسميع</div><div class="v">${num(logs.length)}</div></div>
    <div class="card stat red"><div class="l">طلاب بلا تسجيل</div><div class="v">${num(rows.filter((x) => !x.logs.length).length)}</div></div></div>
  ${offToday ? `<div class="ev-banner">🕌 ${WEEKDAYS[isoDow(m.anchor) - 1]}: عطلة أسبوعية</div>` : `<div class="muted">أيام الدراسة في هذه الفترة (حتى اليوم): <b>${sDays}</b></div>`}
  ${todayEv.map((e) => `<div class="ev-banner">${evIcon(e.type)} ${esc(e.type)}: ${esc(e.title || "")}</div>`).join("")}
  ${allG && halRows.length > 1 ? `<div class="panel"><h3>سجل المتابعة لجميع الحلقات — ${r.label}</h3><div class="table-wrap"><table><thead><tr><th>الحلقة</th>
    <th class="num">الطلاب</th><th class="num">سُجّل لهم</th><th class="num">الجلسات</th><th class="num">آيات الحفظ</th><th class="num">آيات المراجعة</th><th>المعدل</th><th class="no-print"></th></tr></thead><tbody>
    ${halRows.map(([g, h]) => `<tr><td><b>${esc(g)}</b></td><td class="num">${h.n}</td><td class="num">${h.rec} <span class="muted">(${h.n ? Math.round(h.rec * 100 / h.n) : 0}٪)</span></td>
      <td class="num">${h.ses}</td><td class="num">${num(h.nA)}</td><td class="num">${num(h.rA)}</td><td>${h.sc.length ? gradeFromScore(h.sc.reduce((a, b) => a + b, 0) / h.sc.length) : ""}</td>
      <td class="no-print">${g === "بدون حلقة" ? "" : `<button class="btn small outline" data-hg="${esc(g)}">عرض</button>`}</td></tr>`).join("")}
    </tbody></table></div></div>` : ""}
  <div class="table-wrap"><table><thead><tr><th class="num">#</th><th>الطالب</th><th class="num">جلسات الحفظ</th><th class="num">آيات الحفظ</th>
    <th>${day ? "التفاصيل" : "السور المحفوظة"}</th><th class="num">جلسات المراجعة</th><th class="num">آيات المراجعة</th><th>المعدل</th><th class="num">الأيام</th><th class="no-print">تسجيل</th></tr></thead><tbody>
    ${rows.map((x, i) => `${allG && halRows.length > 1 && (i === 0 || gname(rows[i - 1]) !== gname(x)) ? `<tr class="grp-head"><td colspan="10">🕌 ${esc(gname(x))}</td></tr>` : ""}<tr class="${x.logs.length ? "" : "nolog"}"><td class="num">${i + 1}</td><td><b>${esc(x.s.name)}</b><div class="muted" style="font-size:12px">${esc(x.s.group || "")}</div></td>
      <td class="num">${x.newS || ""}</td><td class="num">${x.newA || ""}</td>
      <td style="white-space:normal">${day ? x.logs.map(logText).join("<br>") : esc(x.surahs.join("، "))}${x.logs.length ? "" : '<span class="muted">لم يُسجَّل شيء</span>'}</td>
      <td class="num">${x.revS || ""}</td><td class="num">${x.revA || ""}</td><td>${x.avg != null ? gradeFromScore(x.avg) : ""}</td><td class="num">${x.days || ""}</td>
      <td class="no-print actions"><button class="btn small" data-hifz="${x.s.id}">+ حفظ</button><button class="btn small outline" data-rev="${x.s.id}">+ مراجعة</button></td></tr>`).join("")
      || '<tr><td colspan="10" class="muted">لا يوجد طلاب</td></tr>'}
  </tbody></table></div>`;
}
bind.quran = () => {
  const m = state.memo;
  document.querySelectorAll("[data-per]").forEach((b) => b.onclick = () => { m.period = b.dataset.per; render(); });
  $("#mg").onchange = (e) => { m.group = e.target.value; render(); };
  document.querySelectorAll("[data-hg]").forEach((b) => b.onclick = () => { m.group = b.dataset.hg; render(); });
  $("#mp").onclick = () => { m.anchor = shiftPeriod(m.period, m.anchor, -1); render(); };
  $("#mn").onclick = () => { m.anchor = shiftPeriod(m.period, m.anchor, 1); render(); };
  const st = (id) => state.students.find((s) => s.id === id);
  document.querySelectorAll("[data-hifz]").forEach((b) => b.onclick = () => memoForm(st(b.dataset.hifz), LOG_NEW));
  document.querySelectorAll("[data-rev]").forEach((b) => b.onclick = () => memoForm(st(b.dataset.rev), LOG_REV));
};
// ---------------------------------------------------------------- daily follow-up (subjects + activities, per student)
const DEF_SUBJECTS = ["اللغة العربية", "العلوم الشرعية", "الفرنسية", "الرياضيات"], DEF_ACTIVITIES = ["الرياضة", "النظافة", "نشاط ثقافي"];
const followItems = () => ({ subjects: state.settings.followSubjects?.length ? state.settings.followSubjects : DEF_SUBJECTS,
  activities: state.settings.followActivities?.length ? state.settings.followActivities : DEF_ACTIVITIES });
const MARK = { p: ["✓", "شارك", "ok"], a: ["✗", "غاب", "no"] };
function loadFollow(date) {
  const f = state.follow; if (f.loading === date) return; f.loading = date;
  Promise.all([getDocs(query(collection(db, "dailyFollow"), where("date", "==", date))),
    getDocs(query(collection(db, "quranLogs"), where("date", "==", date)))]).then(([fq, qq]) => {
    f.marks = {}; fq.docs.forEach((d) => { f.marks[d.data().studentId] = d.data().marks || {}; });
    f.quran = new Set(qq.docs.map((d) => d.data().studentId)); f.key = date; render();
  }).catch((e) => { f.loading = null; fail(e); });
}
function loadFollowMonth(m) {
  const f = state.follow; if (f.mloading === m) return; f.mloading = m;
  getDocs(query(collection(db, "dailyFollow"), where("date", ">=", m + "-01"), where("date", "<=", m + "-31")))
    .then((q) => { f.mdocs = q.docs.map((d) => d.data()); f.mkey = m; render(); }).catch((e) => { f.mloading = null; fail(e); });
}
/** Monthly report: per student, how many days took part / absent in each subject or activity. */
function viewFollowReport() {
  const f = state.follow; if (f.mkey !== f.month) loadFollowMonth(f.month);
  const { subjects, activities } = followItems(), cols = subjects.concat(activities);
  const list = state.students.filter((s) => (s.status || ACTIVE) === ACTIVE && (!f.group || s.group === f.group) && (!f.boarding || s.boarding === f.boarding));
  const tot = f.mkey === f.month ? followTotals(f.mdocs || []) : {};
  const cellTxt = (t) => !t || (!t.p && !t.a) ? '<span class="muted">—</span>' : `<span class="chip ok">${t.p}</span>${t.a ? ` <span class="chip no">${t.a}</span>` : ""}`;
  return `<h1>تقرير المتابعة</h1><div class="sub">${monthName(f.month)} — <span class="chip ok">أيام المشاركة</span> <span class="chip no">أيام الغياب</span></div>
  <div class="toolbar"><button class="btn outline small" id="mpv">◀</button><b>${monthName(f.month)}</b><button class="btn outline small" id="mnx" ${f.month >= currentMonth() ? "disabled" : ""}>▶</button>
    <select id="fg"><option value="">كل الحلقات</option>${groups().map((g) => `<option ${f.group === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select>${BOARDING_SELECT_FOLLOW()}
    <button class="btn outline small" id="fmode">⬅ المتابعة اليومية</button><button class="btn outline no-print" onclick="window.print()">🖨️ طباعة</button>
    ${f.mkey !== f.month ? '<span class="muted">جارٍ التحميل…</span>' : ""}</div>
  <div class="table-wrap"><table><thead><tr><th class="num">#</th><th>الطالب</th><th>الدوام</th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>
  ${list.map((s, i) => `<tr><td class="num">${i + 1}</td><td><b>${esc(s.name)}</b><div class="muted" style="font-size:12px">${esc(s.group || "")}</div></td><td>${esc(s.boarding || "—")}</td>
    ${cols.map((c) => `<td class="num">${cellTxt((tot[s.id] || {})[c])}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${3 + cols.length}" class="muted">لا يوجد طلاب</td></tr>`}
  </tbody></table></div>`;
}
function viewFollow() {
  const f = state.follow; if (f.mode === "month") return viewFollowReport();
  if (f.key !== f.date) loadFollow(f.date);
  const { subjects, activities } = followItems(), cols = subjects.concat(activities);
  const list = state.students.filter((s) => (s.status || ACTIVE) === ACTIVE && (!f.group || s.group === f.group) && (!f.boarding || s.boarding === f.boarding));
  const ys = academicStart(f.date), off = offDaysFor(ys).includes(isoDow(f.date));
  const cell = (s, item) => { const v = f.key === f.date ? (f.marks[s.id] || {})[item] : ""; const m = MARK[v];
    return `<td class="num"><button class="btn small ${m ? (v === "p" ? "" : "danger") : "outline"}" data-fs="${s.id}" data-fi="${esc(item)}" title="${m ? m[1] : "غير مسجَّل"}">${m ? m[0] : "·"}</button></td>`; };
  const tot = (item) => list.filter((s) => (f.marks[s.id] || {})[item] === "p").length;
  return `<h1>المتابعة اليومية</h1><div class="sub">الحفظ والمواد الدراسية والأنشطة — لكل طالب حسب دوامه</div>
  <div class="toolbar"><button class="btn outline small" id="fp">◀</button><input type="date" id="fd" value="${f.date}"><button class="btn outline small" id="fn" ${f.date >= today() ? "disabled" : ""}>▶</button>
    <select id="fg"><option value="">كل الحلقات</option>${groups().map((g) => `<option ${f.group === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select>${BOARDING_SELECT_FOLLOW()}
    ${isAdmin() ? '<button class="btn outline small no-print" id="fedit">✏️ المواد والأنشطة</button>' : ""}<button class="btn outline no-print" onclick="window.print()">🖨️ طباعة</button><button class="btn outline small no-print" id="fmode">📊 تقرير شهري</button>
    ${f.key !== f.date ? '<span class="muted">جارٍ التحميل…</span>' : ""}</div>
  ${off ? `<div class="ev-banner">🕌 ${WEEKDAYS[isoDow(f.date) - 1]}: عطلة أسبوعية</div>` : ""}
  <div class="toolbar no-print"><button class="btn small outline" id="ftoday">اليوم</button><button class="btn small outline" id="fyest">أمس</button></div>
  <div class="muted">اضغط الخانة: ✓ شارك ← ✗ غاب ← فارغ. الحفظ يظهر تلقائيًا من «الحفظ والمراجعة».</div>
  <div class="table-wrap"><table><thead><tr><th class="num">#</th><th>الطالب</th><th>الدوام</th><th>الحفظ</th>
    ${subjects.map((x) => `<th>${esc(x)}<br><button class="btn small outline no-print" data-fall="${esc(x)}" title="الكل شارك">الكل ✓</button></th>`).join("")}${activities.map((x) => `<th>🎯 ${esc(x)}<br><button class="btn small outline no-print" data-fall="${esc(x)}" title="الكل شارك">الكل ✓</button></th>`).join("")}<th class="no-print">الصف</th></tr></thead><tbody>
  ${list.map((s, i) => `<tr><td class="num">${i + 1}</td><td><b>${esc(s.name)}</b><div class="muted" style="font-size:12px">${esc(s.group || "")}</div></td>
    <td>${esc(s.boarding || "—")}</td><td class="num">${f.key === f.date ? (f.quran.has(s.id) ? '<span class="chip ok">سُجّل</span>' : '<span class="chip no">—</span>') : ""}</td>
    ${cols.map((c) => cell(s, c)).join("")}<td class="no-print"><button class="btn small outline" data-frow="${s.id}" title="كل المواد: شارك">✓ الكل</button> <button class="btn small outline" data-fclr="${s.id}" title="مسح">🧹</button></td></tr>`).join("") || `<tr><td colspan="${5 + cols.length}" class="muted">لا يوجد طلاب</td></tr>`}
  </tbody>${list.length ? `<tfoot><tr><td></td><td><b>المشاركون</b></td><td></td><td class="num">${list.filter((s) => f.quran.has(s.id)).length}</td>${cols.map((c) => `<td class="num">${tot(c)}</td>`).join("")}<td class="no-print"></td></tr></tfoot>` : ""}</table></div>`;
}
const BOARDING_SELECT_FOLLOW = () => `<select id="fb"><option value="">كل أنواع الدوام</option>${BOARDING.map(([b]) => `<option ${state.follow.boarding === b ? "selected" : ""}>${b}</option>`).join("")}</select>`;
bind.follow = () => {
  const f = state.follow, go = (d) => { f.date = d; render(); };
  $("#fmode").onclick = () => { f.mode = f.mode === "month" ? "day" : "month"; render(); };
  if (f.mode === "month") {
    $("#mpv").onclick = () => { f.month = shiftMonth(f.month, -1); render(); }; $("#mnx").onclick = () => { f.month = shiftMonth(f.month, 1); render(); };
    $("#fg").onchange = (e) => { f.group = e.target.value; render(); }; $("#fb").onchange = (e) => { f.boarding = e.target.value; render(); };
    return;
  }
  $("#fd").onchange = (e) => e.target.value && go(e.target.value > today() ? today() : e.target.value);
  $("#ftoday").onclick = () => go(today()); $("#fyest").onclick = () => go(dAdd(today(), -1));
  $("#fp").onclick = () => go(dAdd(f.date, -1)); $("#fn").onclick = () => go(dAdd(f.date, 1));
  $("#fg").onchange = (e) => { f.group = e.target.value; render(); }; $("#fb").onchange = (e) => { f.boarding = e.target.value; render(); };
  document.querySelectorAll("[data-fs]").forEach((b) => b.onclick = () => {
    const s = state.students.find((x) => x.id === b.dataset.fs), item = b.dataset.fi;
    const cur = (f.marks[s.id] || {})[item] || "", next = cur === "" ? "p" : cur === "p" ? "a" : "";
    f.marks[s.id] = { ...(f.marks[s.id] || {}), [item]: next }; render();
    setDoc(doc(db, "dailyFollow", `${f.date}_${s.id}`), { studentId: s.id, studentName: s.name, group: s.group || "", boarding: s.boarding || "", date: f.date,
      marks: { [item]: next }, updatedAt: new Date() }, { merge: true }).catch(fail);
  });
  /** Set many marks at once (one batched write), e.g. "everyone took part in Maths". */
  const bulk = (pairs, mark) => {
    if (!pairs.length) return;
    const batch = writeBatch(db);
    pairs.forEach(([s, item]) => { f.marks[s.id] = { ...(f.marks[s.id] || {}), [item]: mark };
      batch.set(doc(db, "dailyFollow", `${f.date}_${s.id}`), { studentId: s.id, studentName: s.name, group: s.group || "", boarding: s.boarding || "", date: f.date,
        marks: { [item]: mark }, updatedAt: new Date() }, { merge: true }); });
    render(); batch.commit().then(() => toast("تم")).catch(fail);
  };
  const shown = () => state.students.filter((s) => (s.status || ACTIVE) === ACTIVE && (!f.group || s.group === f.group) && (!f.boarding || s.boarding === f.boarding));
  const allItems = () => { const { subjects, activities } = followItems(); return subjects.concat(activities); };
  document.querySelectorAll("[data-fall]").forEach((b) => b.onclick = () => bulk(shown().map((s) => [s, b.dataset.fall]), "p"));
  document.querySelectorAll("[data-frow]").forEach((b) => b.onclick = () => { const s = state.students.find((x) => x.id === b.dataset.frow); bulk(allItems().map((i) => [s, i]), "p"); });
  document.querySelectorAll("[data-fclr]").forEach((b) => b.onclick = () => { const s = state.students.find((x) => x.id === b.dataset.fclr); bulk(allItems().map((i) => [s, i]), ""); });
  const ed = $("#fedit"); if (ed) ed.onclick = () => {
    const { subjects, activities } = followItems();
    openModal(`<h3>المواد والأنشطة</h3><label>المواد الدراسية (واحدة في كل سطر)</label><textarea id="fsb" rows="5">${esc(subjects.join("\n"))}</textarea>
      <label>الأنشطة (واحد في كل سطر)</label><textarea id="fac" rows="4">${esc(activities.join("\n"))}</textarea>
      <div class="modal-actions"><button class="btn" id="save">حفظ</button><button class="btn outline" id="cancel">إلغاء</button></div>`, (b) => {
      b.querySelector("#cancel").onclick = closeModal;
      b.querySelector("#save").onclick = () => {
        const L = (id) => b.querySelector(id).value.split("\n").map((x) => x.trim().slice(0, 40)).filter(Boolean).slice(0, 12);
        setDoc(doc(db, "settings", "centre"), { followSubjects: L("#fsb"), followActivities: L("#fac") }, { merge: true }).then(() => toast("تم الحفظ")).catch(fail); closeModal();
      };
    });
  };
};

/** Quick entry: pre-filled from the student's last record of this type; a grade button saves. */
async function memoForm(s, type) {
  let last = null;
  try { const q = await getDocs(query(collection(db, "quranLogs"), where("studentId", "==", s.id)));
    last = q.docs.map((d) => d.data()).filter((l) => l.type === type).sort(logOrder).pop() || null; } catch {}
  const n = nextPosition(last) || { surah: "", from: 0, to: 0 };
  openModal(`<h3>${type} — ${esc(s.name)}</h3>
    ${last ? `<div class="muted">آخر ${type}: ${logText(last)} (\u2066${esc(last.date)}\u2069)</div>` : ""}
    <label>السورة</label><select id="ms">${SURAHS.map(([nm, a], i) => `<option value="${nm}" ${nm === n.surah ? "selected" : ""}>${i + 1}. ${nm} (${a})</option>`).join("")}</select>
    <div class="row2"><div><label>من آية</label><input id="mf" type="number" min="1" value="${n.from || ""}"></div>
    <div><label>إلى آية</label><input id="mt" type="number" min="1" value="${n.to || ""}"></div></div>
    <button class="btn small outline" id="mall" type="button">السورة كاملة</button>
    <div class="row2"><div><label>التاريخ</label><input id="md" type="date" value="${today()}"></div><div><label>ملاحظة</label><input id="mnote"></div></div>
    <label>اضغط التقدير للحفظ</label><div class="grade-btns">${GRADES.map((g, i) => `<button class="btn g${i}" data-g="${g}">${g}</button>`).join("")}</div>
    <div class="modal-actions"><button class="btn outline" id="cancel">إلغاء</button></div>`, (b) => {
    if (!n.surah) b.querySelector("#ms").value = "";
    b.querySelector("#cancel").onclick = closeModal;
    b.querySelector("#ms").onchange = () => { b.querySelector("#mf").value = 1; b.querySelector("#mt").value = ""; };
    b.querySelector("#mall").onclick = () => { const x = SURAHS.find((y) => y[0] === b.querySelector("#ms").value); if (x) { b.querySelector("#mf").value = 1; b.querySelector("#mt").value = x[1]; } };
    b.querySelectorAll("[data-g]").forEach((g) => g.onclick = () => {
      const v = (id) => b.querySelector("#" + id).value.trim(); const from = +v("mf") || 0, to = +v("mt") || 0;
      if (!v("ms")) { toast("اختر السورة"); return; }
      if (from && to && to < from) { toast("رقم آية النهاية أصغر من البداية"); return; }
      addDoc(collection(db, "quranLogs"), { studentId: s.id, studentName: s.name, date: v("md") || today(), type, surah: v("ms"), fromAyah: from, toAyah: to,
        grade: g.dataset.g, notes: v("mnote"), teacherName: state.profile?.name || "", createdAt: new Date() })
        .then(() => { toast(`تم تسجيل ${type} لـ ${s.name}`); state.memo.key = null; state.memo.loading = null; render(); }).catch(fail);
      closeModal();
    });
  });
}

// ---------------------------------------------------------------- academic calendar
function viewCalendar() {
  const st = state.calStart ?? academicStart(today()); state.calStart = st;
  const saved = state.calendars[st], terms = termsFor(st), events = eventsFor(st).slice().sort((a, b) => a.from.localeCompare(b.from));
  const now = today(), admin = isAdmin();
  return `<h1>التقويم الدراسي</h1><div class="sub">الفصول الأربعة ومواعيد المراجعة والاختبارات والعطل — تحددها الإدارة</div>
  <div class="toolbar"><button class="btn outline small" id="cp">◀ السابق</button><b>العام الدراسي \u2066${st} / ${st + 1}\u2069</b>
    <button class="btn outline small" id="cn">التالي ▶</button><button class="btn outline no-print" onclick="window.print()">🖨️ طباعة</button></div>
  ${saved ? "" : `<div class="ev-banner">لم تُحدِّد الإدارة تواريخ الفصول لهذا العام بعد؛ تظهر تواريخ افتراضية.${admin ? " عدّلها ثم اضغط «حفظ التقويم»." : ""}</div>`}
  <div class="panel"><h3>أيام العطلة الأسبوعية</h3><div class="offdays">${WEEKDAYS.map((d, i) => `<label class="offday ${offDaysFor(st).includes(i + 1) ? "on" : ""}">
    <input type="checkbox" data-off="${i + 1}" ${offDaysFor(st).includes(i + 1) ? "checked" : ""} ${admin ? "" : "disabled"}> ${d}</label>`).join("")}</div>
    <div class="muted">أيام الدراسة: ${WEEKDAYS.filter((_, i) => !offDaysFor(st).includes(i + 1)).join("، ")}</div></div>
  <div class="panel"><h3>الفصول الدراسية الأربعة</h3><div class="table-wrap"><table><thead><tr><th>الفصل</th><th>البداية</th><th>النهاية</th></tr></thead><tbody>
    ${terms.map((t, i) => `<tr class="${now >= t.from && now <= t.to ? "cur-term" : ""}"><td><b>${esc(t.name)}</b>${now >= t.from && now <= t.to ? ' <span class="chip ok">الحالي</span>' : ""}</td>
      <td>${admin ? `<input type="date" id="tf${i}" value="${t.from}">` : `\u2066${t.from}\u2069`}</td>
      <td>${admin ? `<input type="date" id="tt${i}" value="${t.to}">` : `\u2066${t.to}\u2069`}</td></tr>`).join("")}</tbody></table></div></div>
  <div class="panel"><h3>المراجعة والاختبارات والعطل</h3><div class="table-wrap"><table><thead><tr><th>النوع</th><th>العنوان</th><th>من</th><th>إلى</th>${admin ? '<th class="no-print"></th>' : ""}</tr></thead><tbody>
    ${events.map((e) => `<tr class="${e.type === "عطلة" ? "holiday" : ""}"><td>${evIcon(e.type)} ${esc(e.type)}</td><td><b>${esc(e.title || "")}</b>${now >= e.from && now <= (e.to || e.from) ? ' <span class="chip ok">جارٍ الآن</span>' : ""}</td>
      <td>\u2066${e.from}\u2069</td><td>\u2066${e.to || e.from}\u2069</td>${admin ? `<td class="no-print actions"><button class="btn small outline" data-ev="${e.id}">تعديل</button><button class="btn small danger" data-evdel="${e.id}">حذف</button></td>` : ""}</tr>`).join("")
      || `<tr><td colspan="5" class="muted">لا توجد مواعيد مسجلة</td></tr>`}</tbody></table></div>
    ${admin ? '<button class="btn outline" id="evadd">+ إضافة موعد (مراجعة / اختبارات / عطلة)</button>' : ""}</div>
  ${admin ? '<div class="modal-actions"><button class="btn" id="calsave">💾 حفظ التقويم</button></div>' : ""}`;
}
function saveCalendar(st, terms, events, offDays = offDaysFor(st)) {
  const bad = terms.find((t) => !t.from || !t.to || t.to < t.from);
  if (bad) { toast(`تحقق من تاريخي بداية ونهاية ${bad.name}`); return; }
  setDoc(doc(db, "settings", "calendar_" + st), { terms: terms.map((t) => ({ name: t.name, from: t.from, to: t.to })), offDays: offDays.slice().sort(),
    events: events.slice().sort((a, b) => a.from.localeCompare(b.from)).map((e) => ({ id: e.id, type: e.type, title: (e.title || "").trim(), from: e.from, to: e.to || e.from })),
    updatedAt: new Date() }).then(() => { audit("تعديل التقويم الدراسي", `${st} / ${st + 1}`); toast("تم حفظ التقويم الدراسي"); }).catch(fail);
}
bind.calendar = () => {
  const st = state.calStart;
  $("#cp").onclick = () => { state.calStart = st - 1; render(); };
  $("#cn").onclick = () => { state.calStart = st + 1; render(); };
  if (!isAdmin()) return;
  const curTerms = () => termsFor(st).map((t, i) => ({ name: t.name, from: $("#tf" + i).value, to: $("#tt" + i).value }));
  const curOff = () => [...document.querySelectorAll("[data-off]")].filter((c) => c.checked).map((c) => +c.dataset.off);
  document.querySelectorAll("[data-off]").forEach((c) => c.onchange = () => c.parentElement.classList.toggle("on", c.checked));
  $("#calsave").onclick = () => saveCalendar(st, curTerms(), eventsFor(st), curOff());
  const evForm = (e) => openModal(`<h3>${e.id ? "تعديل الموعد" : "موعد جديد"}</h3>
    <label>النوع</label><select id="et">${EVENT_TYPES.map(([t, i]) => `<option value="${t}" ${e.type === t ? "selected" : ""}>${i} ${t}</option>`).join("")}</select>
    <label>العنوان</label><input id="eti" value="${esc(e.title || "")}" placeholder="مثال: اختبارات الفصل الأول">
    <div class="row2"><div><label>من تاريخ</label><input id="ef" type="date" value="${e.from}"></div><div><label>إلى تاريخ</label><input id="eto" type="date" value="${e.to || e.from}"></div></div>
    <div class="modal-actions"><button class="btn" id="save">حفظ</button><button class="btn outline" id="cancel">إلغاء</button></div>`, (b) => {
    b.querySelector("#cancel").onclick = closeModal;
    b.querySelector("#save").onclick = () => {
      const v = (id) => b.querySelector("#" + id).value.trim(); if (!v("ef")) { toast("حدّد تاريخ البداية"); return; }
      const ne = { id: e.id || Date.now().toString(36), type: v("et"), title: v("eti"), from: v("ef"), to: v("eto") < v("ef") ? v("ef") : v("eto") };
      const list = eventsFor(st).filter((x) => x.id !== ne.id).concat(ne);
      closeModal(); saveCalendar(st, curTerms(), list, curOff());
    };
  });
  $("#evadd").onclick = () => evForm({ type: "مراجعة", title: "", from: today(), to: today() });
  document.querySelectorAll("[data-ev]").forEach((b) => b.onclick = () => evForm(eventsFor(st).find((x) => x.id === b.dataset.ev)));
  document.querySelectorAll("[data-evdel]").forEach((b) => b.onclick = () => { const e = eventsFor(st).find((x) => x.id === b.dataset.evdel);
    confirmBox(`حذف «${e.title || e.type}»؟`, () => saveCalendar(st, curTerms(), eventsFor(st).filter((x) => x.id !== e.id), curOff())); });
};
/** Home: current term, today's holiday/exams, upcoming dates and one-click registers for all halaqat. */
function homeFollowUp() {
  const now = today(), st = academicStart(now), term = termsFor(st).find((t) => now >= t.from && now <= t.to);
  const ev = eventsFor(st).concat(eventsFor(st + 1)), todayEv = eventsOn(ev, now), up = upcomingEvents(ev, now, 30).filter((e) => !todayEv.includes(e)).slice(0, 3);
  return `<div class="panel followup"><div class="row-between"><h3>📅 ${term ? `${esc(term.name)} — حتى \u2066${term.to}\u2069` : "خارج الفصول الدراسية"}</h3>
      <a href="#/calendar" class="btn small outline">التقويم ←</a></div>
    ${offDaysFor(st).includes(isoDow(now)) ? `<div class="ev-banner">🕌 اليوم ${WEEKDAYS[isoDow(now) - 1]}: عطلة أسبوعية</div>` : ""}
    ${todayEv.map((e) => `<div class="ev-banner">${evIcon(e.type)} اليوم: ${esc(e.title || e.type)}</div>`).join("")}
    ${up.map((e) => `<div class="muted">${evIcon(e.type)} ${esc(e.title || e.type)} — \u2066${e.from}\u2069</div>`).join("")}
    <div style="margin-top:10px"><b>📋 سجل متابعة الحفظ لجميع الحلقات:</b>
    ${PERIODS.map(([k, t]) => `<button class="btn small outline" data-fu="${k}">${{ DAY: "اليوم", WEEK: "الأسبوع", MONTH: "الشهر", TERM: "الفصل", YEAR: "العام الدراسي" }[k]}</button>`).join(" ")}</div></div>`;
}

// ---------------------------------------------------------------- centre settings (admin)
const contactLine = () => [state.settings.address, state.settings.phone && "هاتف: \u2066" + state.settings.phone + "\u2069",
  state.settings.email && "البريد: \u2066" + state.settings.email + "\u2069"].filter(Boolean).join(" • ");
function viewSettings() {
  const s = state.settings;
  const f = (id, label, v, extra = "") => `<label>${label}</label><input id="${id}" value="${esc(v || "")}" ${extra}>`;
  return `<h1>إعدادات المركز</h1><div class="sub">تظهر في البطاقات والتقارير والشهادات، وفي الهاتف والحاسوب معًا</div>
  <div class="ev-banner" style="max-width:640px">🔒 حساب الإدارة مؤمَّن: الصلاحية محفوظة في حسابك (لا يوجد بريد مكتوب في الكود).</div>
  <div class="panel" style="max-width:640px">
    ${f("sn", "اسم المركز الكامل", s.name)}${f("sd", "اسم مدير المركز", s.director)}
    <div class="row2"><div>${f("sp", "📞 هاتف المركز", s.phone, 'dir="ltr" type="tel" placeholder="+223 …"')}</div>
      <div>${f("se", "✉️ البريد الإلكتروني للمركز", s.email, 'dir="ltr" type="email" placeholder="exemple@gmail.com"')}</div></div>
    ${f("sa", "📍 العنوان (الحي، المدينة)", s.address)}
    <div class="row2"><div>${f("sy", "العام الدراسي", s.academicYear, 'placeholder="2026 / 2027"')}</div><div>${f("sc", "العملة", s.currency)}</div></div>
    <div class="row2"><div>${f("sdue", "يوم بدء احتساب التأخير (من كل شهر)", s.feeDueDay || 25, 'type="number" min="1" max="31"')}</div>
      <div>${f("spay", "آخر موعد لدفع الرسوم — يُكتب في التذكيرات", s.feePayDay || 30, 'type="number" min="1" max="31"')}</div></div>
    <div class="modal-actions"><button class="btn" id="ssave">💾 حفظ</button></div></div>
  <div class="panel" style="max-width:640px"><h3>النسخ الاحتياطي</h3>
    <p class="muted">ملف واحد فيه كل البيانات (الطلاب، الرسوم، المصروفات، الموظفون، الحفظ، الحضور…). احتفظ به في مكان آمن، ولا تشاركه: فيه بيانات شخصية.</p>
    <button class="btn outline" id="bk">💾 تنزيل نسخة احتياطية</button>
    <label class="btn outline" style="display:inline-block;margin:0 8px">♻️ استرجاع من ملف<input type="file" id="rsfile" accept=".json,application/json" hidden></label></div>`;
}
bind.settings = () => {
  $("#bk").onclick = downloadBackup;
  $("#rsfile").onchange = (e) => { const f = e.target.files[0]; if (f) restoreBackup(f); e.target.value = ""; };
  $("#ssave").onclick = () => {
    const v = (id) => $("#" + id).value.trim();
    if (!v("sn")) { toast("اسم المركز مطلوب"); return; }
    if (v("se") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("se"))) { toast("البريد الإلكتروني غير صحيح"); return; }
    setDoc(doc(db, "settings", "centre"), { name: v("sn"), director: v("sd"), phone: v("sp"), email: v("se"), address: v("sa"),
      academicYear: v("sy"), currency: v("sc") || "فرنك", feeDueDay: Math.min(31, Math.max(1, +v("sdue") || 25)), feePayDay: Math.min(31, Math.max(1, +v("spay") || 30)), updatedAt: new Date() }, { merge: true })
      .then(() => { audit("تعديل إعدادات المركز", v("sn")); toast("تم حفظ إعدادات المركز"); }).catch(fail);
  };
};

// ---------------------------------------------------------------- user guide
function viewGuide() {
  const sec = (ico, t, items) => `<div class="panel"><h3>${ico} ${t}</h3><ol class="steps">${items.map((i) => `<li>${i}</li>`).join("")}</ol></div>`;
  return `<h1>دليل الاستعمال</h1><div class="sub">خطوات مختصرة للمعلمين والإدارة، في الهاتف والحاسوب</div>
  ${sec("📖", "تسجيل الحفظ والمراجعة (للمعلم)", [
    "في الهاتف: تبويب «الحفظ» ← «تسجيل سريع»، ثم اختر الحلقة.",
    "اضغط «حفظ» أو «مراجعة» أمام اسم الطالب؛ تجد السورة والآيات مكتوبة من حيث توقف.",
    "عدّل الآيات إن لزم ثم <b>اضغط التقدير</b> (ممتاز، جيد جدًا…) فيُحفظ التسجيل.",
    "في «التقارير»: يومي، أسبوعي، شهري، فصلي، سنوي، مع زر PDF للطباعة."])}
  ${sec("💰", "الرسوم وتذكير الأولياء (للإدارة)", [
    "«الرسوم الشهرية»: اضغط على خانة الشهر لتسجيل الدفع أو إلغائه.",
    "يبدأ احتساب التأخير من يوم 25 من الشهر، وتقول الرسالة «قبل يوم 30» (يمكن تغييرهما من الإعدادات).",
    "زر «🧾 تذكيرات أولياء الأمور»: تذكير مطبوع بالعربية (يمينًا) والفرنسية (يسارًا)، 2 أو 4 أو 6 في الورقة.",
    "زر 💬 بجانب كل طالب يفتح واتساب برسالة جاهزة بالعربية والفرنسية."])}
  ${sec("🪪", "البطاقات", [
    "«الطلاب» ← 🪪 لبطاقة طالب واحد، أو «بطاقات الطلاب» لكل المعروضين (10 في الورقة).",
    "أضف الصورة والاسم بالفرنسية من «تعديل ملف الطالب». للأسماء الفرنسية دفعة واحدة: «🔤 استيراد الأسماء الفرنسية» والصق عمودين من Excel.",
    "بطاقات الموظفين من صفحة «الموظفون»."])}
  ${sec("📅", "التقويم الدراسي", [
    "«التقويم الدراسي»: أيام العطلة الأسبوعية (الجمعة والأحد)، وتواريخ الفصول الأربعة، والمراجعة والاختبارات والعطل.",
    "احفظ التقويم مرة في بداية كل عام دراسي؛ فيظهر في الرئيسية وفي سجلات المتابعة."])}
  ${sec("📴", "العمل بدون إنترنت والتحديث", [
    "افتح الموقع أو التطبيق مرة واحدة مع الإنترنت؛ بعدها يعمل بدونه، وتُرسل التغييرات وحدها عند عودة الاتصال.",
    "الموقع يتحدث وحده. التطبيق يتحدث وحده عند فتحه (عبر Wi-Fi افتراضيًا)، أو من زر «تحديث» في الرئيسية.",
    "«⚙️ إعدادات المركز» ← «تنزيل نسخة احتياطية» مرة كل أسبوع على الأقل، و«استرجاع من ملف» عند الحاجة."])}
  ${isAdmin() ? sec("🔐", "تأمين الحساب والتطبيق (للإدارة، مرة واحدة)", [
    "<b>صلاحية الإدارة:</b> تأكد أن «إعدادات المركز» تُظهر «🔒 حساب الإدارة مؤمَّن»، ثم انشر ملف القواعد الجديد <code>firestore.rules</code> من Firebase Console ← Firestore ← Rules.",
    "<b>مفتاح الموقع:</b> console.cloud.google.com ← اختر مشروع centre-al-imam-malik ← APIs & Services ← Credentials ← «Browser key» ← Application restrictions: <b>Websites</b> ← أضف <code>https://youssoufsid.github.io/*</code> ثم احفظ. إن توقف الدخول فأزل القيد.",
    "<b>مفتاح الأندرويد:</b> نفس الصفحة ← المفتاح الآخر ← Application restrictions: <b>Android apps</b> ← package <code>ml.centre.imammalik</code> ← أضف بصمة SHA-1 لمفتاح التوقيع (انظر ملف تعليمات المفتاح الخاص).",
    "<b>مفتاح توقيع التطبيق:</b> أضف أسرار المستودع الأربعة (RELEASE_KEYSTORE_BASE64, RELEASE_STORE_PASSWORD, RELEASE_KEY_ALIAS, RELEASE_KEY_PASSWORD) من GitHub ← Settings ← Secrets and variables ← Actions. بعدها احذف التطبيق من الهاتف وثبّته مرة واحدة من الرابط الثابت."]) : ""}`;
}

// ---------------------------------------------------------------- phone app
function viewPhone() {
  return `<h1>تطبيق الهاتف</h1><div class="sub">التثبيت والتحديث على الهاتف والحاسوب</div>
  <div class="panel phone-panel">
    <h3>تثبيت التطبيق أو تحديثه على هاتف أندرويد</h3>
    <a class="btn big" href="${APK_URL}">⬇️ تنزيل أحدث إصدار</a>
    <ol class="steps">
      <li>افتح هذه الصفحة على الهاتف واضغط «تنزيل أحدث إصدار».</li>
      <li>بعد التنزيل افتح الملف <b>centre-imam-malik.apk</b>.</li>
      <li>إذا طلب الهاتف الإذن اختر «السماح من هذا المصدر»، ثم اضغط <b>تثبيت</b> (أو <b>تحديث</b>).</li>
    </ol>
    <p class="muted">التحديث لا يمسح البيانات؛ كل البيانات محفوظة في السحابة ومشتركة بين الهاتف والحاسوب.
      وبعد هذا التثبيت يُظهر التطبيق نفسه زر «تحديث» كلما صدر إصدار جديد.</p>
  </div>
  <div class="panel">
    <h3>💻 الحاسوب</h3>
    <p>لوحة الحاسوب تتحدث تلقائيًا؛ يكفي فتح الرابط (أو أيقونة التطبيق المثبتة):</p>
    <p class="ltr-link"><a href="${SITE_URL}">${SITE_URL}</a></p>
    <p class="muted">يمكن أيضًا فتح هذا الرابط على الهاتف واختيار «إضافة إلى الشاشة الرئيسية».</p>
    <button class="btn small outline" id="copySite">نسخ الرابط</button>
  </div>`;
}
bind.phone = () => { const b = $("#copySite"); if (b) b.onclick = () => navigator.clipboard?.writeText(SITE_URL).then(() => toast("تم نسخ الرابط")); };

// ---------------------------------------------------------------- welcome after login (once per session)
const SALAWAT = "اللهم صلِّ وسلِّم وبارك على نبينا محمد، وعلى آله وصحبه أجمعين ﷺ";
function showWelcome() {
  const name = (state.profile?.name || "").trim();
  const box = document.createElement("div"); box.id = "welcome";
  const step1 = `<div class="wl-step">
      <img class="wl-logo" src="logo.png" alt=""><span class="flag-ml big"><i></i><i></i><i></i></span>
      <div class="wl-basmala">بسم الله الرحمن الرحيم</div>
      <h1>أهلًا وسهلًا بك${name ? ` يا <span class="wl-name">${esc(name)}</span>` : ""}</h1>
      <div class="wl-sub">${esc(state.settings.name || DEFAULT_NAME)}</div>
      <div class="wl-orn">❁ ❁ ❁</div>
      <div class="wl-salawat">${SALAWAT}</div>
      <div class="wl-dua">${DUA.replace(/\s*آمين$/, "")}</div>
      <div class="wl-amin">آمين</div>
      <button class="wl-btn" id="wl1">الدخول إلى المركز ←</button></div>`;
  const step2 = `<div class="wl-step wl-arch-page"><div class="wl-arch"><div class="wl-arch-in" style="background-image:url(building.jpg)"></div></div>
      <div class="wl-verse">﴿ادْخُلُوهَا بِسَلَامٍ آمِنِينَ﴾</div><div class="wl-ref">سورة الحجر، الآية 46</div>
      <button class="wl-btn" id="wl2">الدخول ←</button></div>`;
  box.innerHTML = step1; document.body.appendChild(box);
  const done = () => { sessionStorage.setItem("welcomed", "1"); box.classList.add("out"); setTimeout(() => box.remove(), 450); };
  box.querySelector("#wl1").onclick = () => { box.innerHTML = step2; box.querySelector("#wl2").onclick = done; };
}

// ---------------------------------------------------------------- backup & restore (all data in one file)
const BACKUP_COLLECTIONS = ["students", "halaqat", "payments", "expenses", "teachers", "payroll", "settings", "quranLogs", "dailyFollow", "attendance", "grades",
  "cashAdvances", "teacherAttendance", "announcements", "users", "auditLog"];
const NO_RESTORE = ["users", "auditLog"];   // kept in the file for reference; never written back (accounts and the audit trail are protected)
/** Firestore timestamps are stored as {__ts: milliseconds} so they come back as real dates. */
const serialize = (v) => (v && typeof v.toDate === "function" ? { __ts: v.toDate().getTime() } : Array.isArray(v) ? v.map(serialize)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, serialize(x)])) : v);
const deserialize = (v) => (v && typeof v === "object" && "__ts" in v ? new Date(v.__ts) : Array.isArray(v) ? v.map(deserialize)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deserialize(x)])) : v);
async function downloadBackup() {
  toast("جارٍ تجهيز النسخة الاحتياطية…");
  const out = { app: "centre-imam-malik", format: 2, date: new Date().toISOString() };
  for (const c of BACKUP_COLLECTIONS) {
    try { out[c] = (await getDocs(collection(db, c))).docs.map((d) => ({ id: d.id, ...serialize(d.data()) })); } catch { out[c] = null; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: "application/json" }));
  a.download = `centre-imam-malik-backup-${today()}.json`; a.click();
  localStorage.setItem("lastBackup", today()); toast("✅ تم تنزيل النسخة الاحتياطية"); render();
}
/** Restore: records with the same id are overwritten with the file's values; nothing is deleted. */
function restoreBackup(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let data; try { data = JSON.parse(reader.result); } catch { toast("الملف غير صالح"); return; }
    if (data.app !== "centre-imam-malik") { toast("هذا ليس ملف نسخة احتياطية لهذا التطبيق"); return; }
    const cols = BACKUP_COLLECTIONS.filter((c) => !NO_RESTORE.includes(c) && Array.isArray(data[c]));
    const total = cols.reduce((a, c) => a + data[c].length, 0);
    if (!total) { toast("الملف لا يحتوي بيانات"); return; }
    confirmBox(`استرجاع ${total} سجل من نسخة بتاريخ ${String(data.date || "").slice(0, 10)}؟ تُحدَّث السجلات المتطابقة، ولا يُحذف أي شيء.`, async () => {
      try {
        let n = 0, batch = writeBatch(db), inBatch = 0;
        for (const c of cols) for (const r of data[c]) {
          const { id, ...rest } = r; batch.set(doc(db, c, id), deserialize(rest), { merge: true }); n++;
          if (++inBatch === 400) { await batch.commit(); batch = writeBatch(db); inBatch = 0; }
        }
        if (inBatch) await batch.commit();
        audit("استرجاع نسخة احتياطية", `${n} سجل من ${String(data.date || "").slice(0, 10)}`); toast(`✅ تم استرجاع ${n} سجل`);
      } catch (e) { fail(e); }
    }, "استرجاع");
  };
  reader.readAsText(file);
}
const backupDue = () => { const l = localStorage.getItem("lastBackup"); return !l || dAdd(l, 7) <= today(); };

// ---------------------------------------------------------------- home
/** Today's recitation records, fetched once per day for the home alerts. */
function loadHomeLogs() {
  const t = today(); if (state.homeLogs?.date === t) return;
  state.homeLogs = { date: t, logs: null };
  getDocs(query(collection(db, "quranLogs"), where("date", "==", t)))
    .then((q) => { state.homeLogs = { date: t, logs: q.docs.map((d) => d.data()) }; render(); })
    .catch(() => { state.homeLogs = { date: t, logs: [] }; });
}
const VERSES = [["وَلَقَدْ يَسَّرْنَا الْقُرْآنَ لِلذِّكْرِ فَهَلْ مِن مُّدَّكِرٍ", "سورة القمر، الآية 17"], ["وَقُل رَّبِّ زِدْنِي عِلْمًا", "سورة طه، الآية 114"],
  ["إِنَّ هَٰذَا الْقُرْآنَ يَهْدِي لِلَّتِي هِيَ أَقْوَمُ", "سورة الإسراء، الآية 9"], ["خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ", "حديث شريف — رواه البخاري"]];
function viewHome() {
  const active = state.students.filter((s) => (s.status || ACTIVE) === ACTIVE);
  const m = currentMonth(), hm = state.filters.homeMonth || m, months = academicMonths(m), t = today();
  const billable = active.filter((s) => (s.monthlyFee || 0) > 0);
  const sum = (l) => l.reduce((a, p) => a + (p.amount || 0), 0);
  const monthlyOf = (mm) => state.payments.filter((p) => p.type === "monthly" && p.month === mm);
  const monthly = monthlyOf(hm), paidIds = new Set(monthly.map((p) => p.studentId));
  const paidCount = billable.filter((s) => paidIds.has(s.id)).length;
  const expected = billable.reduce((a, s) => a + s.monthlyFee, 0), collected = sum(monthly);
  const pct = expected ? Math.round(collected * 100 / expected) : 0;
  const d = new Date(), v = VERSES[Math.floor(d / 864e5) % VERSES.length];
  const dateAr = d.toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long", year: "numeric", numberingSystem: "latn" });
  let hijri = ""; try { hijri = d.toLocaleDateString(HIJRI_LOCALE, { day: "numeric", month: "long", year: "numeric" }); } catch {}
  const st = academicStart(t), offToday = offDaysFor(st).includes(isoDow(t)), evNow = eventsOn(eventsFor(st).concat(eventsFor(st + 1)), t);
  const schoolToday = isSchoolDay(t, offDaysFor(st), eventsFor(st).concat(eventsFor(st + 1)));
  const staffAct = state.staff.filter((x) => (x.status || ACTIVE) === ACTIVE);
  const salPaid = state.payroll.filter((p) => p.month === hm && (p.received || 0) > 0).length;
  // ---- alerts: [colour, text, action label, link / element id]
  const alerts = [];
  if (isAdmin()) { const arr = arrearsList(months, state.students);
    if (arr.length) alerts.push(["red", `${arr.length} طالبًا متأخرون عن الدفع — ${money(arr.reduce((a, x) => a + x.amount, 0))} للتحصيل`, "عرض", "#/fees", "homeRem"]); }
  if (offToday) alerts.push(["gray", `🕌 اليوم ${WEEKDAYS[isoDow(t) - 1]}: عطلة أسبوعية`]);
  evNow.forEach((e) => alerts.push(["amber", `${evIcon(e.type)} اليوم: ${esc(e.title || e.type)}`, "التقويم", "#/calendar"]));
  if (schoolToday && active.length) { loadHomeLogs(); const logs = state.homeLogs?.logs;
    if (logs) { const done = new Set(logs.map((l) => l.studentId)); const miss = active.filter((s) => !done.has(s.id)).length;
      if (miss) alerts.push(["amber", `لم يُسجَّل حفظ ولا مراجعة اليوم لـ ${miss} طالبًا`, "تسجيل", "#/quran"]); } }
  if (isAdmin() && staffAct.length && salPaid < staffAct.length) alerts.push(["amber", `الرواتب: ${salPaid} من ${staffAct.length} مسجّلة لشهر ${monthName(hm)}`, "عرض", "#/payroll"]);
  if (isAdmin() && backupDue()) alerts.push(["amber", `💾 ${localStorage.getItem("lastBackup") ? "مرّ أسبوع على آخر نسخة احتياطية" : "لم تُنزَّل نسخة احتياطية بعد"}`, "نزّلها الآن", "javascript:void 0", "dlBackup"]);
  const recent = state.students.slice().sort((a, b) => (b.enrollmentDate || "").localeCompare(a.enrollmentDate || "") || b.id.localeCompare(a.id)).slice(0, 4);
  const boys = active.filter((s) => s.gender === "ذكر").length, girls = active.filter((s) => s.gender === "أنثى").length;
  const sections = [["#/students", "👥", active.length, "الطلاب", `${boys} طالب • ${girls} طالبة`], ["#/halaqat", "🕌", groups().length, "الحلقات", "حلقات التحفيظ"],
    ["#/quran", "📖", "", "الحفظ والمراجعة", "سجل المتابعة"],
    ...(isAdmin() ? [["#/staff", "👨‍🏫", staffAct.length, "الموظفون", "المدرسون والعمال"]] : []), ["#/calendar", "📅", "", "التقويم الدراسي", "الفصول والعطل"]];
  const maxBar = Math.max(1, expected);
  return `<div class="hero2"><div class="mali-bar"></div><div class="hero2-body">
      <div class="hero2-tag">● ${esc(state.settings.name || DEFAULT_NAME)}${state.settings.address ? " · " + esc(state.settings.address) : ""}</div>
      <div class="hero2-verse notr">﴿${v[0]}﴾</div><div class="hero2-ref">${v[1]}</div>
      <div class="hero2-line">📅 ${esc(dateAr)}${hijri ? ` · ${esc(hijri)}` : ""}</div>
      ${state.settings.phone ? `<div class="hero2-line">📞 <span dir="ltr">${esc(state.settings.phone)}</span></div>` : ""}
      <div class="hero2-hi">مرحبًا بك — ${esc((state.profile?.name || "").trim() || (isAdmin() ? "الإدارة" : "المعلم"))} · السنة الدراسية ${yearLabel(m)}</div>
      <div class="hero2-btns">${isAdmin() ? '<a href="#/fees" class="hb gold">💰 دفع جديد</a>' : '<a href="#/quran" class="hb gold">📖 تسجيل الحفظ</a>'}
        ${isAdmin() ? '<a href="#/quran" class="hb">📖 الحفظ</a>' : ""}<a href="#/students" class="hb">👥 الطلاب</a>
        ${isAdmin() ? '<a href="#/expenses" class="hb">🧾 مصروف</a><a href="javascript:void 0" class="hb" id="homeRem2">🔔 تذكير</a>' : ""}</div>
    </div></div>
  ${alerts.length ? `<div class="panel alerts"><div class="row-between"><h3>تنبيهات</h3><span class="badge-n">${alerts.length}</span></div>
    ${alerts.map(([c, txt, act, href, id]) => `<div class="al"><span class="dot ${c}"></span><span class="al-t">${txt}</span>
      ${act ? `<a class="pill-btn" href="${href}"${id ? ` id="${id}"` : ""}>${act}</a>` : ""}</div>`).join("")}</div>` : ""}
  ${isAdmin() ? `<div class="panel"><select id="hm" class="month-sel">${months.map((x) => `<option value="${x}" ${x === hm ? "selected" : ""}>${monthName(x)}</option>`).join("")}</select></div>
  <div class="stat4">
    <div class="st dark"><div class="l">المحصَّل</div><div class="v">${amt(collected)}</div><div class="s">${pct}٪ من ${money(expected)}</div></div>
    <div class="st"><div class="l">الباقي</div><div class="v" style="color:var(--red)">${amt(Math.max(0, expected - collected))}</div></div>
    <div class="st"><div class="l">دفعوا</div><div class="v"><span style="color:var(--green)">${paidCount}</span> / ${billable.length}</div></div>
    <div class="st"><div class="l">اليوم</div><div class="v">${amt(sum(state.payments.filter((p) => p.paidOn === t)))}</div><div class="s">${state.payments.filter((p) => p.paidOn === t).length} دفعة</div></div></div>
  <div class="panel"><h3>خزينة الشهر</h3><div class="treasury"><div><span>المحصَّل</span><b style="color:var(--green)">${money(collected + sum(state.payments.filter((p) => p.type === "registration" && p.month === hm)))}</b></div>
    <div><span>المصروفات</span><b style="color:var(--red)">${money(sum(state.expenses.filter((e) => e.month === hm)))}</b></div>
    <div><span>الرصيد</span><b>${money(collected + sum(state.payments.filter((p) => p.type === "registration" && p.month === hm)) - sum(state.expenses.filter((e) => e.month === hm)))}</b></div></div></div>
  <div class="panel"><div class="row-between"><h3>الرسوم الدراسية حسب الشهر</h3><span class="muted chart-key"><i class="k1"></i> متوقَّع <i class="k2"></i> المحصَّل</span></div>
    <div class="chart">${months.map((x) => { const c = sum(monthlyOf(x)); return `<div class="bar" title="${monthName(x)}: ${money(c)}"><div class="b1"><div class="b2" style="height:${Math.min(100, Math.round(c * 100 / maxBar))}%"></div></div><span>${AR_MONTHS[+x.slice(5) - 1]}</span></div>`; }).join("")}</div></div>
  <div class="panel"><h3>حسب الحلقة — ${monthName(hm)}</h3><div class="table-wrap"><table><thead><tr><th>الحلقة</th><th class="num">مدفوع</th><th class="num">المحصَّل / المتوقَّع</th><th style="width:26%"></th></tr></thead><tbody>
    ${groups().map((g) => { const l = billable.filter((s) => s.group === g), ids = new Set(l.map((s) => s.id)); const c = sum(monthly.filter((p) => ids.has(p.studentId))), e = l.reduce((a, s) => a + s.monthlyFee, 0);
      const n = l.filter((s) => paidIds.has(s.id)).length; return `<tr><td><b>${esc(g)}</b></td><td class="num">${n}/${l.length}</td><td class="num">${num(c)} <span class="muted">/ ${num(e)}</span></td>
        <td><div class="progress sm"><div style="width:${e ? Math.round(c * 100 / e) : 0}%"></div></div></td></tr>`; }).join("")}</tbody></table></div></div>
  <div class="panel"><div class="row-between"><h3>الموظفون · ${monthName(hm)}</h3><span class="pill-red">${salPaid} / ${staffAct.length}</span></div>
    <div class="muted">المرتبات المدفوعة</div><div class="progress"><div style="width:${staffAct.length ? Math.round(salPaid * 100 / staffAct.length) : 0}%"></div></div></div>` : ""}
  ${homeFollowUp()}
  <div class="row-between"><h3 class="sec-title">أقسام المركز</h3>${isAdmin() ? '<a href="#/report" class="muted">التقرير الشهري ←</a>' : ""}</div>
  <div class="sections">${sections.map(([h, i, n, tt, sub]) => `<a href="${h}" class="sec-card"><span class="sec-ico">${i}</span>
    ${n !== "" ? `<b class="sec-n">${n}</b>` : ""}<span class="sec-t">${tt}</span><span class="sec-sub">${esc(sub)}</span></a>`).join("")}</div>
  ${(() => { const top = active.filter((s) => s.hizbs > 0).sort((a, b) => b.hizbs - a.hizbs).slice(0, 5);
    return top.length ? `<h3 class="sec-title">🏆 لوحة الشرف — الأكثر حفظًا</h3><div class="panel">${honorList(top)}</div>` : ""; })()}
  ${recent.length ? `<h3 class="sec-title">أحدث الطلاب المسجلين</h3><div class="recent">${recent.map((s) => `<div class="recent-card">
    <span class="avatar big">${safePhoto(s.photo) ? `<img src="${safePhoto(s.photo)}" alt="">` : "👤"}</span><div><b>${esc(s.name)}</b>
    <div><span class="pill num">🔢 \u2066${studentNumber(s.id)}\u2069</span>${s.group ? `<span class="pill">🕌 ${esc(s.group)}</span>` : ""}</div>
    ${s.enrollmentDate ? `<div class="muted">📅 \u2066${esc(s.enrollmentDate)}\u2069</div>` : ""}</div>
    ${(s.status || ACTIVE) === ACTIVE ? '<span class="ok-check">✅</span>' : ""}</div>`).join("")}</div>` : ""}
  <h3 class="sec-title">الحلقات</h3>
  <div class="halaqa-cards">${groups().map((g) => { const l = active.filter((s) => s.group === g); const h = state.halaqat.find((x) => x.name === g);
    const bb = l.filter((s) => s.gender === "ذكر").length, gg = l.filter((s) => s.gender === "أنثى").length;
    return `<a href="#/students" data-g="${esc(g)}" class="glink hcard"><b>${esc(g)}</b>
      <div class="muted">${h?.teacher ? "👤 " + esc(h.teacher) : "لم يُحدَّد المعلم"}${h?.schedule ? " • 🕒 " + esc(h.schedule) : ""}</div>
      <div class="hnums"><span><b>${l.length}</b> طالب</span><span>👦 ${bb}</span><span>👧 ${gg}</span></div></a>`; }).join("")}</div>
  <div class="panel dua-card notr"><div class="dua-t">دعاء</div><div class="dua-b">${DUA}</div></div>
  <div class="panel count-line">العدد: ${active.length} طالبًا · ${boys} ولدًا · ${girls} بنتًا</div>`;
}
bind.home = () => {
  const b = $("#dlBackup"); if (b) b.onclick = downloadBackup;
  const hmSel = $("#hm"); if (hmSel) hmSel.onchange = () => { state.filters.homeMonth = hmSel.value; render(); };
  // «تذكير»: open the fees page with the parent reminders ready
  ["#homeRem", "#homeRem2"].forEach((id) => { const e = $(id); if (e) e.onclick = (ev) => { ev.preventDefault(); state.openReminders = true; location.hash = "#/fees"; }; });
  document.querySelectorAll(".glink").forEach((a) => a.onclick = () => { state.filters.group = a.dataset.g; });
  document.querySelectorAll("[data-fu]").forEach((b) => b.onclick = () => { Object.assign(state.memo, { period: b.dataset.fu, anchor: today(), group: "" }); location.hash = "#/quran"; });
};

// ---------------------------------------------------------------- students
function viewStudents() {
  const list = filterStudents(state.students);
  return `<h1>الطلاب</h1><div class="sub">${state.students.length} طالب مسجل</div>
  <div class="toolbar"><input id="fq" placeholder="🔍 بحث بالاسم أو الهاتف" value="${esc(state.filters.q)}">${groupSelect()}${boardingSelect()}
    <button class="btn" id="add">+ إضافة طالب</button><button class="btn outline" id="cards">🪪 بطاقات الطلاب</button>${isAdmin() ? `<button class="btn outline" id="permits">🚪 بطاقات الإذن (${state.students.filter((s) => s.exitPermit && (s.status || ACTIVE) === ACTIVE).length})</button>` : ""}<button class="btn outline" id="frimp">🔤 استيراد الأسماء الفرنسية</button><button class="btn outline no-print" onclick="window.print()">🖨️ طباعة</button>
    <span class="muted">${list.length} نتيجة</span></div>
  <div class="table-wrap"><table><thead><tr><th class="num">#</th><th>الاسم</th><th>الجنس</th><th>الحلقة</th><th>الدوام</th><th>المعلم</th><th>هاتف ولي الأمر</th>
  <th class="num">الأحزاب</th>${isAdmin() ? '<th class="num">الرسوم الشهرية</th>' : ""}<th>الحالة</th><th class="no-print"></th></tr></thead><tbody>
  ${list.map((s, i) => `<tr><td class="num">${i + 1}</td><td><span class="avatar">${safePhoto(s.photo) ? `<img src="${safePhoto(s.photo)}" alt="">` : ""}</span><b>${esc(s.name)}</b>${s.exitPermit ? ' <span title="له إذن خروج">🚪</span>' : ""}${s.nameFr ? `<div class="fr muted" style="font-size:12px">${esc(s.nameFr)}</div>` : ""}</td><td>${esc(s.gender)}</td><td>${esc(s.group)}</td><td>${esc(s.boarding)}</td>
    <td>${esc(s.teacher)}</td><td>${guardianPhone(s)}</td><td class="num">${s.hizbs || 0}/60</td>
    ${isAdmin() ? `<td class="num">${num(s.monthlyFee)}</td>` : ""}
    <td><span class="chip ${(s.status || ACTIVE) === ACTIVE ? "ok" : "gray"}">${esc(s.status || ACTIVE)}</span></td>
    <td class="actions no-print"><button class="btn small outline" data-edit="${s.id}">تعديل</button>
    <button class="btn small gold" data-cert="${s.id}" title="شهادة">🎓</button>
    <button class="btn small outline" data-card="${s.id}" title="بطاقة الطالب">🪪</button>
    ${isAdmin() ? `<button class="btn small danger" data-del="${s.id}">حذف</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="11" class="muted">لا توجد نتائج</td></tr>`}
  </tbody></table></div>`;
}
bind.students = () => {
  bindFilters();
  $("#add").onclick = () => studentForm({ status: ACTIVE, enrollmentDate: today(), group: state.filters.group && state.filters.group !== "-" ? state.filters.group : "" });
  $("#frimp").onclick = importFrenchNames;
  const pm = $("#permits"); if (pm) pm.onclick = () => printPermits(filterStudents(state.students).filter((s) => s.exitPermit && (s.status || ACTIVE) === ACTIVE));
  $("#cards").onclick = () => printCards(filterStudents(state.students).filter((s) => (s.status || ACTIVE) === ACTIVE));
  document.querySelectorAll("[data-card]").forEach((b) => b.onclick = () => printCards([state.students.find((s) => s.id === b.dataset.card)]));
  document.querySelectorAll("[data-cert]").forEach((b) => b.onclick = () => printCertificate(state.students.find((s) => s.id === b.dataset.cert)));
  document.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () => studentForm(state.students.find((s) => s.id === b.dataset.edit)));
  document.querySelectorAll("[data-del]").forEach((b) => b.onclick = () => {
    const s = state.students.find((x) => x.id === b.dataset.del);
    confirmBox(`حذف «${s.name}» وكل سجلاته (الحضور، التسميع، الدرجات، المدفوعات)؟`, () => deleteStudent(s));
  });
};

/** Reads an image file, centre-crops it to 3:4 and returns a small JPEG data URL (~10 KB). */
function resizePhoto(file, w = 240, h = 320) {
  return new Promise((ok, ko) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const r = Math.max(w / img.width, h / img.height), sw = w / r, sh = h / r;
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d").drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h);
      URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("تعذّرت قراءة الصورة")); };
    img.src = url;
  });
}

/** Photo box + buttons for the student and staff forms (camera offered on phones). */
const photoPickerHtml = (photo) => `<div class="photo-pick"><div class="ph-box" id="phBox">${safePhoto(photo) ? `<img src="${safePhoto(photo)}" alt="">` : "👤"}</div><div>
  <label class="btn small outline">📷 إضافة / تغيير الصورة<input type="file" id="phFile" accept="image/*" hidden></label>
  <button class="btn small danger ${photo ? "" : "hidden"}" id="phDel" type="button">حذف الصورة</button>
  <div class="muted" style="font-size:12px">تظهر على البطاقة. على الهاتف يمكن التقاطها بالكاميرا.</div></div></div>`;
/** Wires the picker; returns a getter: undefined = unchanged, "" = removed, data URL = new photo. */
function bindPhotoPicker(b) {
  let photo;
  const show = (p) => { b.querySelector("#phBox").innerHTML = safePhoto(p) ? `<img src="${safePhoto(p)}" alt="">` : "👤"; b.querySelector("#phDel").classList.toggle("hidden", !p); };
  b.querySelector("#phFile").onchange = (e) => { const f = e.target.files[0]; if (!f) return;
    resizePhoto(f).then((p) => { photo = p; show(p); }).catch(fail); };
  b.querySelector("#phDel").onclick = () => { photo = ""; show(""); };
  return () => photo;
}

/** Paste two columns copied from Excel (Arabic name, French name); students are matched by name and shown before anything is saved. */
function importFrenchNames() {
  openModal(`<h3>استيراد الأسماء الفرنسية</h3>
    <p class="muted">في Excel: حدّد عمودين (الاسم بالعربية، ثم الاسم بالفرنسية) ← انسخ ← الصق هنا. تُطابَق الأسماء العربية مع الطلاب المسجلين، وترى النتيجة قبل الحفظ.</p>
    <textarea id="frt" rows="8" dir="auto" placeholder="أحمد إبراهيم&#9;Ahmed Ibrahim"></textarea>
    <div id="frres" class="muted" style="margin:8px 0"></div>
    <div class="modal-actions"><button class="btn" id="frgo" disabled>حفظ الأسماء</button><button class="btn outline" id="cancel">إلغاء</button></div>`, (b) => {
    let match = null;
    const check = () => {
      match = matchFrenchNames(parseNamePairs(b.querySelector("#frt").value), state.students);
      const r = match;
      b.querySelector("#frres").innerHTML = `✅ سيُحدَّث <b>${r.matched.length}</b> طالب • بلا تغيير ${r.unchanged}` +
        (r.notFound.length ? `<br>⚠️ لم يُعثر عليهم (${r.notFound.length}): ${esc(r.notFound.slice(0, 8).join("، "))}${r.notFound.length > 8 ? "…" : ""}` : "") +
        (r.ambiguous.length ? `<br>⚠️ اسم مكرر بين عدة طلاب (تُرك): ${esc(r.ambiguous.slice(0, 5).join("، "))}` : "");
      b.querySelector("#frgo").disabled = !r.matched.length;
    };
    b.querySelector("#frt").oninput = check;
    b.querySelector("#cancel").onclick = closeModal;
    b.querySelector("#frgo").onclick = async () => {
      try {
        const batch = writeBatch(db);
        match.matched.forEach(({ student, nameFr }) => batch.set(doc(db, "students", student.id), { nameFr: nameFr.slice(0, 120), updatedAt: new Date() }, { merge: true }));
        await batch.commit(); audit("استيراد الأسماء الفرنسية", `${match.matched.length} طالب`); toast(`✅ تم تحديث ${match.matched.length} اسمًا فرنسيًا`); closeModal();
      } catch (e) { fail(e); }
    };
  });
}

function studentForm(s) {
  const opts = groups().map((g) => `<option ${s.group === g ? "selected" : ""}>${esc(g)}</option>`).join("");
  openModal(`<h3>${s.id ? "تعديل ملف الطالب" : "إضافة طالب"}</h3>
    ${photoPickerHtml(s.photo)}
    <label>الاسم الكامل بالعربية</label><input id="n" value="${esc(s.name)}">
    <label>Nom complet en français (الاسم بالفرنسية)</label><input id="nfr" dir="ltr" style="text-align:left" value="${esc(s.nameFr)}" placeholder="Ex. Adama Diallo">
    <div class="row2"><div><label>الجنس</label><select id="g"><option></option><option ${s.gender === "ذكر" ? "selected" : ""}>ذكر</option><option ${s.gender === "أنثى" ? "selected" : ""}>أنثى</option></select></div>
    <div><label>الحلقة</label><select id="gr"><option value="">بدون حلقة</option>${opts}</select></div></div>
    <label>نوع الدوام</label><select id="bo"><option value="">غير محدد</option>${BOARDING.map(([b, d]) => `<option value="${b}" ${s.boarding === b ? "selected" : ""}>${b} — ${d}</option>`).join("")}</select>
    <div class="row2"><div><label>تاريخ الميلاد</label><input id="bd" type="date" value="${esc(s.birthDate)}"></div>
    <div><label>تاريخ التسجيل</label><input id="ed" type="date" value="${esc(s.enrollmentDate)}"></div></div>
    <div class="row2"><div><label>هاتف ولي الأمر</label><input id="ph" dir="ltr" value="${esc(s.phone)}"></div>
    <div><label>المعلم</label><input id="t" value="${esc(s.teacher)}"></div></div>
    <div class="row2"><div><label>المستوى</label><input id="lv" value="${esc(s.level)}"></div><div><label>العنوان</label><input id="ad" value="${esc(s.address)}"></div></div>
    ${isAdmin() ? `<div class="row2"><div><label>الرسوم الشهرية</label><input id="mf" type="number" min="0" value="${s.monthlyFee || ""}"></div>
    <div><label>رسوم التسجيل</label><input id="rf" type="number" min="0" value="${s.registrationFee || ""}"></div></div>` : ""}
    ${isAdmin() ? `<label class="chk"><input type="checkbox" id="xp" ${s.exitPermit ? "checked" : ""}> 🚪 له إذن بالخروج (تُطبع له بطاقة الإذن)</label>` : ""}
    <label>الحالة</label><select id="st"><option ${s.status !== "متوقف" ? "selected" : ""}>نشط</option><option ${s.status === "متوقف" ? "selected" : ""}>متوقف</option></select>
    <div class="modal-actions"><button class="btn" id="save">حفظ</button><button class="btn outline" id="cancel">إلغاء</button></div>`, (b) => {
    b.querySelector("#gr").onchange = (e) => { const h = state.halaqat.find((x) => x.name === e.target.value); if (h?.teacher && !b.querySelector("#t").value) b.querySelector("#t").value = h.teacher; };
    b.querySelector("#cancel").onclick = closeModal;
    const getPhoto = bindPhotoPicker(b);
    b.querySelector("#save").onclick = () => {
      const v = (id) => b.querySelector("#" + id)?.value?.trim() ?? "";
      if (!v("n")) { toast("اسم الطالب مطلوب"); return; }
      const data = { name: v("n"), nameFr: v("nfr"), gender: v("g"), group: v("gr"), boarding: v("bo"), birthDate: v("bd"), enrollmentDate: v("ed"), phone: v("ph"),
        teacher: v("t"), level: v("lv"), address: v("ad"), status: v("st"), updatedAt: new Date() };
      if (isAdmin()) { data.exitPermit = !!b.querySelector("#xp")?.checked; data.monthlyFee = +v("mf") || 0; data.registrationFee = +v("rf") || 0; }
      const ref = s.id ? doc(db, "students", s.id) : doc(collection(db, "students"));
      if (!s.id) data.hizbs = 0;
      const photo = getPhoto(); if (photo !== undefined) data.photo = photo;
      setDoc(ref, data, { merge: true }).then(() => toast(s.id ? "تم تحديث بيانات الطالب" : "تمت إضافة الطالب")).catch(fail);
      closeModal();
    };
  });
}

async function deleteStudent(s) {
  try {
    const batch = writeBatch(db);
    let n = 0;
    for (const c of ["attendance", "quranLogs", "grades", "payments"]) {
      const snap = await getDocs(query(collection(db, c), where("studentId", "==", s.id)));
      snap.forEach((d) => { batch.delete(d.ref); n++; });
    }
    batch.delete(doc(db, "students", s.id));
    await batch.commit();
    audit("حذف طالب", `${s.name} (${s.group || "بدون حلقة"}) مع ${n} سجل`);
    toast(`تم حذف ${s.name} و${n} سجلًا مرتبطًا به`);
  } catch (e) { fail(e); }
}

// ---------------------------------------------------------------- halaqat
function viewHalaqat() {
  const reg = new Set(state.halaqat.map((h) => h.name));
  const extra = groups().filter((g) => !reg.has(g));
  return `<h1>الحلقات</h1><div class="sub">${state.halaqat.length} حلقة مسجلة</div>
  ${isAdmin() ? '<div class="toolbar"><button class="btn" id="addh">+ حلقة جديدة</button></div>' : ""}
  <div class="table-wrap"><table><thead><tr><th>الحلقة</th><th>المعلم</th><th>المواعيد</th><th class="num">الطلاب</th><th>ملاحظات</th><th></th></tr></thead><tbody>
  ${state.halaqat.map((h) => `<tr><td><b>${esc(h.name)}</b></td><td>${esc(h.teacher)}</td><td>${esc(h.schedule)}</td>
    <td class="num">${state.students.filter((s) => s.group === h.name && (s.status || ACTIVE) === ACTIVE).length}</td><td>${esc(h.notes)}</td>
    <td class="actions">${isAdmin() ? `<button class="btn small outline" data-h="${h.id}">تعديل</button>` : ""}</td></tr>`).join("")}
  ${extra.map((g) => `<tr><td>${esc(g)} <span class="chip gray">غير مسجلة</span></td><td></td><td></td>
    <td class="num">${state.students.filter((s) => s.group === g).length}</td><td></td>
    <td class="actions">${isAdmin() ? `<button class="btn small" data-reg="${esc(g)}">تسجيل</button>` : ""}</td></tr>`).join("")}
  </tbody></table></div>`;
}
bind.halaqat = () => {
  $("#addh") && ($("#addh").onclick = () => halaqaForm({}));
  document.querySelectorAll("[data-h]").forEach((b) => b.onclick = () => halaqaForm(state.halaqat.find((h) => h.id === b.dataset.h)));
  document.querySelectorAll("[data-reg]").forEach((b) => b.onclick = () => halaqaForm({ name: b.dataset.reg }));
};
function halaqaForm(h) {
  openModal(`<h3>${h.id ? "تعديل الحلقة" : "حلقة جديدة"}</h3>
    <label>اسم الحلقة</label><input id="n" value="${esc(h.name)}"><label>المعلم</label><input id="t" value="${esc(h.teacher)}">
    <label>المواعيد</label><input id="sc" value="${esc(h.schedule)}" placeholder="السبت–الأربعاء 16:00–18:00">
    <label>ملاحظات</label><input id="no" value="${esc(h.notes)}">
    <div class="modal-actions"><button class="btn" id="save">حفظ</button><button class="btn outline" id="cancel">إلغاء</button>
    ${h.id ? '<button class="btn danger" id="del">حذف الحلقة</button>' : ""}</div>`, (b) => {
    b.querySelector("#cancel").onclick = closeModal;
    b.querySelector("#del") && (b.querySelector("#del").onclick = () => confirmBox(`حذف «${h.name}»؟ لا يُحذف أي طالب.`, () => {
      deleteDoc(doc(db, "halaqat", h.id)).then(() => { audit("حذف حلقة", h.name); toast("حُذفت الحلقة"); }).catch(fail); }));
    b.querySelector("#save").onclick = async () => {
      const name = b.querySelector("#n").value.trim(), teacher = b.querySelector("#t").value.trim();
      if (!name) { toast("اسم الحلقة مطلوب"); return; }
      if (state.halaqat.some((x) => x.name === name && x.id !== h.id)) { toast("توجد حلقة بهذا الاسم"); return; }
      try {
        const ref = h.id ? doc(db, "halaqat", h.id) : doc(collection(db, "halaqat"));
        const batch = writeBatch(db);
        batch.set(ref, { name, teacher, schedule: b.querySelector("#sc").value.trim(), notes: b.querySelector("#no").value.trim(), updatedAt: new Date() });
        // Renaming / changing teacher updates the students of the halaqa (same behaviour as the app).
        if (h.name && (h.name !== name || (h.teacher || "") !== teacher)) {
          state.students.filter((s) => s.group === h.name).forEach((s) => {
            const upd = { group: name, updatedAt: new Date() };
            if (!s.teacher || s.teacher === h.teacher) upd.teacher = teacher;
            batch.update(doc(db, "students", s.id), upd);
          });
        }
        await batch.commit(); closeModal(); toast("تم حفظ الحلقة");
      } catch (e) { fail(e); }
    };
  });
}

// ---------------------------------------------------------------- fee arrears & parent reminders
// A month's fee is overdue from the due day (default the 25th) of that month — same rule as the phone app (Fees.kt).
const FR_MONTHS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const frMonthName = (m) => { const [y, mm] = m.split("-"); return `${FR_MONTHS[+mm - 1] ?? m} ${y}`; };
const dueDay = () => Math.min(31, Math.max(1, +state.settings.feeDueDay || 25));   // arrears start counting from this day
const payDay = () => Math.min(31, Math.max(1, +state.settings.feePayDay || 30));   // «pay before day N», written in reminders
// Pure rules live in logic.js; these wrappers feed them the page's state (calendar terms, settings, payments).
const periodRange = (p, anchor) => _periodRange(p, anchor, termsFor);
const shiftPeriod = (p, anchor, delta) => _shiftPeriod(p, anchor, delta, termsFor);
const isMonthDue = (m, t = today()) => _isMonthDue(m, t, dueDay());
const feeArrears = (s, months) => _feeArrears(s, months, state.payments, today(), dueDay());
/** Arrears of a student in an academic year: unpaid due months and the amount still owed (fee × due months − paid). */
const arrearsList = (months, students) => students.filter((s) => (s.status || ACTIVE) === ACTIVE && (s.monthlyFee || 0) > 0)
  .map((s) => feeArrears(s, months)).filter((a) => a.amount > 0)
  .sort((a, b) => (a.s.group || "\uFFFF").localeCompare(b.s.group || "\uFFFF", "ar") || a.s.name.localeCompare(b.s.name, "ar"));
/** Arabic + French WhatsApp message (same text as the phone app). */
function reminderMessage(a) {
  const c = state.settings.currency || "فرنك", d = payDay(), name = state.settings.name || DEFAULT_NAME;
  return `السلام عليكم ورحمة الله وبركاته،\nنُذكّركم بأن على الطالب/ة ${a.s.name} رسومًا دراسية متأخرة${a.months.length ? " عن: " + a.months.map(monthName).join("، ") : ""}.\n` +
    `المبلغ المتأخر: ${plainNum(a.amount)} ${c}\n(تُستحق الرسوم قبل يوم ${d} من كل شهر). نرجو التسوية في أقرب وقت، جزاكم الله خيرًا.\n\n` +
    `Assalamou alaykoum wa rahmatullah,\nNous vous rappelons que l'élève ${a.s.nameFr || a.s.name} a des frais de scolarité impayés${a.months.length ? " pour : " + a.months.map(frMonthName).join(", ") : ""}.\n` +
    `Montant dû : ${plainNum(a.amount)} FCFA\n(Les frais sont exigibles avant le ${d} de chaque mois.) Merci de régulariser dès que possible. Qu'Allah vous récompense.\n\n` +
    `${name}${state.settings.phone ? " • " + state.settings.phone : ""}`;
}
/** One printed slip: Arabic in the right column, French in the left column, aligned row by row. */
function reminderSlip(a) {
  const d = payDay(), c = state.settings.currency || "فرنك", contact = [state.settings.phone, state.settings.email].filter(Boolean).join("  •  ");
  const row = (cls, ar, fr) => `<div class="slip-row ${cls}"><div class="ar">${ar}</div><div class="frc">${fr}</div></div>`;
  return `<div class="slip"><div class="slip-head"><div class="ar"><b>${esc(state.settings.name || DEFAULT_NAME)}</b></div>
      <img src="logo.png" alt=""><div class="frc">${CENTRE_FR}</div></div>
    ${row("slip-title", "تذكير بدفع الرسوم الدراسية", "Rappel de paiement des frais de scolarité")}
    ${row("slip-to", `<b>إلى وليّ أمر الطالب/ة: ${esc(a.s.name)}</b>${a.s.group ? ` — ${esc(a.s.group)}` : ""}`,
      `<b>À l'attention du parent / tuteur de l'élève : ${esc(a.s.nameFr || a.s.name)}</b>`)}
    ${a.months.length ? row("slip-months", `الأشهر غير المسدَّدة: ${a.months.map(monthName).join("، ")}`, `Mois impayés : ${a.months.map(frMonthName).join(", ")}`) : ""}
    ${row("slip-amount", `المبلغ المتأخر: \u2066${plainNum(a.amount)}\u2069 ${esc(c)}`, `Montant dû : ${plainNum(a.amount)} FCFA`)}
    ${row("slip-msg", `نرجو التكرّم بتسوية المبلغ في أقرب وقت. تُستحق الرسوم قبل يوم ${d} من كل شهر. جزاكم الله خيرًا.`,
      `Nous vous prions de bien vouloir régler ce montant dès que possible. Les frais sont exigibles avant le ${d} de chaque mois. Qu'Allah vous récompense.`)}
    <div class="slip-foot"><span>الإدارة</span><span class="fr">${esc(contact)} • ${frDate(today())}</span><span class="fr">L'administration</span></div></div>`;
}
/** Print preview: several slips per A4 (2 / 4 / 6), plus a WhatsApp list to send them one by one. */
function showReminders(list, label) {
  if (!list.length) { toast("لا يوجد طلاب متأخرون 👍"); return; }
  const box = document.createElement("div"); box.id = "cert"; box.dataset.slips = "4";
  const draw = () => { box.querySelector(".slips").className = "slips per" + box.dataset.slips; };
  box.innerHTML = `<div class="no-print cert-actions">
      <div><b>تذكيرات أولياء الأمور — ${esc(label)} (${list.length})</b></div>
      <div style="margin:8px 0">عدد التذكيرات في الورقة A4: ${[2, 4, 6].map((n) => `<button class="btn small ${n === 4 ? "" : "outline"}" data-n="${n}">${n}</button>`).join(" ")}</div>
      <button class="btn" id="cprint">🖨️ طباعة</button> <button class="btn outline" id="cclose">إغلاق</button>
      <details class="wa-list"><summary>💬 إرسال عبر واتساب (${list.filter((a) => waNumber(a.s.phone)).length} لديهم رقم)</summary>
        ${list.map((a) => { const l = waLink(a.s.phone, reminderMessage(a)); return `<div class="wa-row"><span>${esc(a.s.name)} <span class="muted">${esc(a.s.group || "")}</span></span>
          ${l ? `<a class="wa" href="${l}" target="_blank" rel="noopener">💬 إرسال</a>` : '<span class="muted">لا رقم</span>'}</div>`; }).join("")}</details></div>
    <div class="slips per4">${list.map(reminderSlip).join("")}</div>`;
  document.body.appendChild(box); document.body.classList.add("cert-mode");
  box.querySelectorAll("[data-n]").forEach((b) => b.onclick = () => { box.dataset.slips = b.dataset.n; box.querySelectorAll("[data-n]").forEach((x) => x.classList.toggle("outline", x !== b)); draw(); });
  box.querySelector("#cprint").onclick = () => window.print();
  box.querySelector("#cclose").onclick = () => { box.remove(); document.body.classList.remove("cert-mode"); };
}

// ---------------------------------------------------------------- monthly fees grid
function viewFees() {
  const months = academicMonths(state.filters.year);
  const cm = currentMonth();
  const isDue = (m) => isMonthDue(m);
  const dueMonths = months.filter(isDue).length;
  const list = filterStudents(state.students).filter((s) => (s.status || ACTIVE) === ACTIVE || state.payments.some((p) => p.studentId === s.id));
  const pay = {}; state.payments.filter((p) => p.type === "monthly").forEach((p) => { pay[`${p.month}_${p.studentId}`] = p; });
  let totPaid = 0, totDue = 0, totLate = 0;  // arrears summed per student (advance payments don't offset others)
  const rows = list.map((s, i) => {
    const fee = s.monthlyFee || 0;
    let paid = 0;
    const cells = months.map((m) => { const p = pay[`${m}_${s.id}`]; if (p) paid += p.amount || 0;
      const cls = p ? "paid" : (isDue(m) && fee > 0 ? "late" : (m > cm ? "future" : ""));
      return `<td class="cell ${cls}" data-s="${s.id}" data-m="${m}" title="${monthName(m)}">${p ? num(p.amount) : (isDue(m) && fee > 0 ? "—" : "")}</td>`; }).join("");
    const due = fee * dueMonths; const late = Math.max(0, due - paid);
    totPaid += paid; totDue += due; totLate += late;
    const arr = late ? { s, months: months.filter((m) => isDue(m) && !pay[`${m}_${s.id}`]), amount: late } : null;
    const wa = arr ? waLink(s.phone, reminderMessage(arr)) : null;
    return `<tr><td class="num">${i + 1}</td><td><b>${esc(s.name)}</b><div class="muted" style="font-size:12px">${esc(s.group)}</div></td>
      <td class="num">${num(fee)}</td>${cells}<td class="num"><b>${num(paid)}</b></td><td class="num">${num(due)}</td>
      <td class="num" style="color:${late ? "var(--red)" : "inherit"}"><b>${num(late)}</b></td>
      <td class="no-print">${late ? `<button class="slipbtn" data-rem="${s.id}" title="طباعة تذكير">🖨️</button>` : ""}${wa ? `<a class="wa" href="${wa}" target="_blank" rel="noopener" title="تذكير ولي الأمر عبر واتساب (عربي وفرنسي)">💬</a>` : ""}</td></tr>`;
  }).join("");
  const colTotals = months.map((m) => list.reduce((a, s) => a + (pay[`${m}_${s.id}`]?.amount || 0), 0));
  return `<h1>الرسوم الشهرية</h1><div class="sub">العام الدراسي ${yearLabel(state.filters.year)} — اضغط على خانة الشهر لتسجيل الدفع أو إلغائه</div>
  <div class="cards"><div class="card stat green"><div class="l">المحصَّل (${dueMonths} أشهر مستحقة)</div><div class="v">${amt(totPaid)}</div></div>
    <div class="card stat"><div class="l">المستحق حتى الآن</div><div class="v">${amt(totDue)}</div></div>
    <div class="card stat red"><div class="l">المتأخرات</div><div class="v">${amt(totLate)}</div></div></div>
  <div class="toolbar"><button class="btn outline small" id="py">◀ السنة السابقة</button><b>${yearLabel(state.filters.year)}</b>
    <button class="btn outline small" id="ny">السنة التالية ▶</button>
    <input id="fq" placeholder="🔍 بحث" value="${esc(state.filters.q)}">${groupSelect()}
    <button class="btn outline no-print" onclick="window.print()">🖨️ طباعة</button>
    <button class="btn gold no-print" id="remAll">🧾 تذكيرات أولياء الأمور</button></div>
  <div class="muted" style="margin-bottom:6px">يبدأ احتساب التأخير من يوم ${dueDay()} من كل شهر، وآخر موعد للدفع المكتوب في التذكير: يوم ${payDay()}.</div>
  <div class="table-wrap grid"><table><thead><tr><th class="num">#</th><th>الطالب</th><th class="num">الرسم</th>
    ${months.map((m) => `<th class="num">${AR_MONTHS[+m.slice(5) - 1]}</th>`).join("")}
    <th class="num">المدفوع</th><th class="num">المستحق</th><th class="num">المتأخرات</th><th class="no-print">تذكير</th></tr></thead>
  <tbody>${rows || '<tr><td colspan="18" class="muted">لا يوجد طلاب</td></tr>'}</tbody>
  <tfoot><tr><td></td><td>المجموع</td><td></td>${colTotals.map((t) => `<td class="num">${num(t)}</td>`).join("")}
    <td class="num">${num(totPaid)}</td><td class="num">${num(totDue)}</td><td class="num">${num(totLate)}</td><td class="no-print"></td></tr></tfoot></table></div>`;
}
bind.fees = () => {
  bindFilters();
  if (state.openReminders) { state.openReminders = false; setTimeout(() => $("#remAll")?.click(), 50); }
  const months = academicMonths(state.filters.year);
  $("#remAll").onclick = () => showReminders(arrearsList(months, filterStudents(state.students)),
    state.filters.group && state.filters.group !== "-" ? state.filters.group : "كل الحلقات");
  document.querySelectorAll("[data-rem]").forEach((b) => b.onclick = () => {
    const s = state.students.find((x) => x.id === b.dataset.rem); showReminders(arrearsList(months, [s]), s.name); });
  $("#py").onclick = () => { state.filters.year = shiftMonth(academicMonths(state.filters.year)[0], -12); render(); };
  $("#ny").onclick = () => { state.filters.year = shiftMonth(academicMonths(state.filters.year)[0], 12); render(); };
  document.querySelectorAll("td.cell").forEach((td) => td.onclick = () => {
    const s = state.students.find((x) => x.id === td.dataset.s); const m = td.dataset.m;
    const p = state.payments.find((x) => x.id === `${m}_${s.id}`);
    if (p) { confirmBox(`إلغاء دفع ${s.name} لشهر ${monthName(m)} (${money(p.amount)})؟`, () =>
      deleteDoc(doc(db, "payments", p.id)).then(() => { audit("إلغاء دفع", `${s.name} — ${monthName(m)} — ${money(p.amount)}`); toast("تم إلغاء الدفع"); }).catch(fail), "إلغاء الدفع"); return; }
    payForm(s, m, "monthly", s.monthlyFee);
  });
};
function payForm(s, m, type, def) {
  openModal(`<h3>${type === "monthly" ? `دفع ${monthName(m)}` : "رسوم التسجيل"} — ${esc(s.name)}</h3>
    <label>المبلغ</label><input id="a" type="number" min="0" value="${def || ""}"><label>تاريخ الدفع</label><input id="d" type="date" value="${today()}">
    <div class="modal-actions"><button class="btn" id="save">حفظ</button><button class="btn outline" id="cancel">إلغاء</button></div>`, (b) => {
    b.querySelector("#a").focus();
    b.querySelector("#cancel").onclick = closeModal;
    b.querySelector("#save").onclick = () => {
      const amount = +b.querySelector("#a").value || 0; if (amount <= 0) { toast("أدخل المبلغ"); return; }
      const id = type === "monthly" ? `${m}_${s.id}` : `reg_${s.id}`;
      setDoc(doc(db, "payments", id), { studentId: s.id, studentName: s.name, month: type === "monthly" ? m : currentMonth(), amount,
        paidOn: b.querySelector("#d").value || today(), recordedBy: state.profile?.name || "", type, updatedAt: new Date() })
        .then(() => { audit(type === "monthly" ? "دفع رسوم شهرية" : "دفع رسوم تسجيل", `${s.name} — ${type === "monthly" ? monthName(m) + " — " : ""}${money(amount)}`); toast("تم تسجيل الدفع"); })
        .catch(fail);
      closeModal();
    };
  });
}

// ---------------------------------------------------------------- registration fees
function viewRegistration() {
  const reg = {}; state.payments.filter((p) => p.type === "registration").forEach((p) => { reg[p.studentId] = p; });
  const list = filterStudents(state.students).filter((s) => (s.registrationFee || 0) > 0 || reg[s.id]);
  const paid = list.reduce((a, s) => a + (reg[s.id]?.amount || 0), 0);
  const rest = list.filter((s) => !reg[s.id]).reduce((a, s) => a + (s.registrationFee || 0), 0);
  return `<h1>رسوم التسجيل</h1><div class="sub">تُدفع مرة واحدة لكل طالب</div>
  <div class="cards"><div class="card stat green"><div class="l">المحصَّل</div><div class="v">${amt(paid)}</div></div>
  <div class="card stat red"><div class="l">المتبقي</div><div class="v">${amt(rest)}</div></div>
  <div class="card stat"><div class="l">لم يدفعوا</div><div class="v">${list.filter((s) => !reg[s.id]).length}</div></div></div>
  <div class="toolbar"><input id="fq" placeholder="🔍 بحث" value="${esc(state.filters.q)}">${groupSelect()}<button class="btn outline no-print" onclick="window.print()">🖨️ طباعة</button></div>
  <div class="table-wrap"><table><thead><tr><th class="num">#</th><th>الطالب</th><th>الحلقة</th><th class="num">المستحق</th><th class="num">المدفوع</th><th>تاريخ الدفع</th><th>الحالة</th><th class="no-print"></th></tr></thead><tbody>
  ${list.map((s, i) => { const p = reg[s.id]; return `<tr><td class="num">${i + 1}</td><td><b>${esc(s.name)}</b></td><td>${esc(s.group)}</td>
    <td class="num">${num(s.registrationFee)}</td><td class="num">${p ? num(p.amount) : ""}</td><td>${esc(p?.paidOn || "")}</td>
    <td>${p ? '<span class="chip ok">مدفوع</span>' : '<span class="chip no">غير مدفوع</span>'}</td>
    <td class="actions no-print">${p ? `<button class="btn small outline" data-undo="${s.id}">إلغاء</button>` : `<button class="btn small" data-pay="${s.id}">تسجيل الدفع</button>`}</td></tr>`; }).join("")}
  </tbody></table></div>`;
}
bind.registration = () => {
  bindFilters();
  document.querySelectorAll("[data-pay]").forEach((b) => b.onclick = () => { const s = state.students.find((x) => x.id === b.dataset.pay); payForm(s, null, "registration", s.registrationFee); });
  document.querySelectorAll("[data-undo]").forEach((b) => b.onclick = () => { const s = state.students.find((x) => x.id === b.dataset.undo);
    confirmBox(`إلغاء رسوم تسجيل ${s.name}؟`, () => deleteDoc(doc(db, "payments", `reg_${s.id}`)).then(() => { audit("إلغاء دفع", `${s.name} — رسوم تسجيل`); toast("تم الإلغاء"); }).catch(fail), "إلغاء الدفع"); });
};

// ---------------------------------------------------------------- expenses
function viewExpenses() {
  const m = state.filters.expMonth;
  const list = state.expenses.filter((e) => e.month === m).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const total = list.reduce((a, e) => a + (e.amount || 0), 0);
  const byCat = {}; list.forEach((e) => { byCat[e.category] = (byCat[e.category] || 0) + (e.amount || 0); });
  return `<h1>المصروفات</h1><div class="sub">${monthName(m)}</div>
  <div class="toolbar"><button class="btn outline small" id="pm">◀</button><b>${monthName(m)}</b><button class="btn outline small" id="nm">▶</button>
    <button class="btn" id="adde">+ تسجيل مصروف</button><button class="btn outline no-print" onclick="window.print()">🖨️ طباعة</button></div>
  <div class="cards"><div class="card stat red"><div class="l">مجموع المصروفات</div><div class="v">${amt(total)}</div></div>
  ${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="card stat"><div class="l">${esc(c)}</div><div class="v" style="font-size:18px">${amt(v)}</div></div>`).join("")}</div>
  <div class="table-wrap"><table><thead><tr><th>التاريخ</th><th>النوع</th><th>البيان</th><th class="num">المبلغ</th><th>سجّله</th><th class="no-print"></th></tr></thead><tbody>
  ${list.map((e) => `<tr><td>${esc(e.date)}</td><td>${esc(e.category)}</td><td>${esc(e.note)}${e.observation ? ` <span class="muted">(${esc(e.observation)})</span>` : ""}</td>
    <td class="num"><b>${num(e.amount)}</b></td><td>${esc(e.recordedBy)}</td>
    <td class="actions no-print">${e.salaryMonth ? '<span class="muted" style="font-size:12px">من شاشة الرواتب</span>' :
      `<button class="btn small outline" data-e="${e.id}">تعديل</button><button class="btn small danger" data-de="${e.id}">حذف</button>`}</td></tr>`).join("")
    || '<tr><td colspan="6" class="muted">لا توجد مصروفات لهذا الشهر</td></tr>'}
  </tbody><tfoot><tr><td colspan="3">المجموع</td><td class="num">${num(total)}</td><td colspan="2"></td></tr></tfoot></table></div>`;
}
bind.expenses = () => {
  $("#pm").onclick = () => { state.filters.expMonth = shiftMonth(state.filters.expMonth, -1); render(); };
  $("#nm").onclick = () => { state.filters.expMonth = shiftMonth(state.filters.expMonth, 1); render(); };
  $("#adde").onclick = () => expenseForm({ date: today(), category: EXPENSE_CATEGORIES[1] });
  document.querySelectorAll("[data-e]").forEach((b) => b.onclick = () => expenseForm(state.expenses.find((x) => x.id === b.dataset.e)));
  document.querySelectorAll("[data-de]").forEach((b) => b.onclick = () => { const e = state.expenses.find((x) => x.id === b.dataset.de);
    confirmBox(`حذف المصروف (${e.category} — ${money(e.amount)})؟`, () => deleteDoc(doc(db, "expenses", e.id))
      .then(() => { audit("حذف مصروف", `${e.category} — ${money(e.amount)} (${e.date})`); toast("تم حذف المصروف"); }).catch(fail)); });
};
function expenseForm(e) {
  openModal(`<h3>${e.id ? "تعديل المصروف" : "مصروف جديد"}</h3>
    <label>النوع</label><select id="c">${EXPENSE_CATEGORIES.map((c) => `<option ${e.category === c ? "selected" : ""}>${c}</option>`).join("")}</select>
    <div class="row2"><div><label>المبلغ</label><input id="a" type="number" min="0" value="${e.amount || ""}"></div>
    <div><label>التاريخ</label><input id="d" type="date" value="${esc(e.date)}"></div></div>
    <label>البيان / ملاحظة</label><input id="n" value="${esc(e.note)}">
    <div class="modal-actions"><button class="btn" id="save">حفظ</button><button class="btn outline" id="cancel">إلغاء</button></div>`, (b) => {
    b.querySelector("#cancel").onclick = closeModal;
    b.querySelector("#save").onclick = () => {
      const amount = +b.querySelector("#a").value || 0; if (amount <= 0) { toast("أدخل المبلغ"); return; }
      const date = b.querySelector("#d").value || today();
      const ref = e.id ? doc(db, "expenses", e.id) : doc(collection(db, "expenses"));
      const category = b.querySelector("#c").value;
      setDoc(ref, { category, amount, date, month: date.slice(0, 7), note: b.querySelector("#n").value.trim(),
        recordedBy: state.profile?.name || "", updatedAt: new Date() }, { merge: true })
        .then(() => { audit(e.id ? "تعديل مصروف" : "تسجيل مصروف", `${category} — ${money(amount)} (${date})`); toast("تم حفظ المصروف"); }).catch(fail);
      state.filters.expMonth = date.slice(0, 7);
      closeModal();
    };
  });
}

// ---------------------------------------------------------------- summary (academic year)
function viewSummary() {
  const months = academicMonths(state.filters.year);
  const inYear = (x) => x.month >= months[0] && x.month <= months[11];
  const ps = state.payments.filter(inYear), es = state.expenses.filter(inYear);
  const monthly = ps.filter((p) => p.type === "monthly").reduce((a, p) => a + (p.amount || 0), 0);
  const reg = ps.filter((p) => p.type === "registration").reduce((a, p) => a + (p.amount || 0), 0);
  const exp = es.reduce((a, e) => a + (e.amount || 0), 0);
  const cats = {}; es.forEach((e) => { cats[e.category] = (cats[e.category] || 0) + (e.amount || 0); });
  const rows = months.map((m) => {
    const mo = ps.filter((p) => p.month === m && p.type === "monthly").reduce((a, p) => a + (p.amount || 0), 0);
    const rg = ps.filter((p) => p.month === m && p.type === "registration").reduce((a, p) => a + (p.amount || 0), 0);
    const ex = es.filter((e) => e.month === m).reduce((a, e) => a + (e.amount || 0), 0);
    const payers = ps.filter((p) => p.month === m && p.type === "monthly").length;
    return `<tr class="mrow" data-m="${m}" title="اضغط لعرض البيانات المالية لهذا الشهر"><td>📄 ${monthName(m)}</td><td class="num">${num(mo)}</td><td class="num">${payers || ""}</td><td class="num">${num(rg)}</td>
      <td class="num">${num(mo + rg)}</td><td class="num">${num(ex)}</td><td class="num" style="color:${mo + rg - ex < 0 ? "var(--red)" : "var(--green)"}"><b>${num(mo + rg - ex)}</b></td></tr>`;
  }).join("");
  return `<h1>الملخص المالي</h1><div class="sub">العام الدراسي ${yearLabel(state.filters.year)} (سبتمبر – أوت)</div>
  <div class="toolbar"><button class="btn outline small" id="py">◀ السنة السابقة</button><b>${yearLabel(state.filters.year)}</b>
    <button class="btn outline small" id="ny">السنة التالية ▶</button><button class="btn outline no-print" onclick="window.print()">🖨️ طباعة</button></div>
  <div class="cards"><div class="card stat green"><div class="l">الرسوم الشهرية</div><div class="v">${amt(monthly)}</div></div>
    <div class="card stat green"><div class="l">رسوم التسجيل</div><div class="v">${amt(reg)}</div></div>
    <div class="card stat"><div class="l">إجمالي الإيرادات</div><div class="v">${amt(monthly + reg)}</div></div>
    <div class="card stat red"><div class="l">المصروفات</div><div class="v">${amt(exp)}</div></div>
    <div class="card stat ${monthly + reg - exp >= 0 ? "green" : "red"}"><div class="l">الرصيد الصافي</div><div class="v">${amt(monthly + reg - exp)}</div></div></div>
  <div class="panel"><h3>حسب الشهر <span class="muted" style="font-size:13px;font-weight:400">— اضغط على الشهر لعرض تفاصيله</span></h3><div class="table-wrap"><table><thead><tr><th>الشهر</th><th class="num">الرسوم الشهرية</th><th class="num">عدد الدافعين</th>
    <th class="num">رسوم التسجيل</th><th class="num">الإيرادات</th><th class="num">المصروفات</th><th class="num">الصافي</th></tr></thead>
    <tbody>${rows}</tbody><tfoot><tr><td>المجموع</td><td class="num">${num(monthly)}</td><td></td><td class="num">${num(reg)}</td>
    <td class="num">${num(monthly + reg)}</td><td class="num">${num(exp)}</td><td class="num">${num(monthly + reg - exp)}</td></tr></tfoot></table></div></div>
  ${Object.keys(cats).length ? `<div class="panel"><h3>المصروفات حسب النوع</h3><div class="table-wrap"><table><tbody>
    ${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<tr><td>${esc(c)}</td><td class="num">${num(v)}</td></tr>`).join("")}</tbody></table></div></div>` : ""}
  <div class="panel"><h3>حسب الحلقة (الرسوم الشهرية)</h3><div class="table-wrap"><table><thead><tr><th>الحلقة</th><th class="num">الطلاب</th><th class="num">المحصَّل</th></tr></thead><tbody>
    ${groups().map((g) => { const ids = new Set(state.students.filter((s) => s.group === g).map((s) => s.id));
      return `<tr><td>${esc(g)}</td><td class="num">${ids.size}</td><td class="num">${num(ps.filter((p) => p.type === "monthly" && ids.has(p.studentId)).reduce((a, p) => a + (p.amount || 0), 0))}</td></tr>`; }).join("")}
  </tbody></table></div></div>`;
}
bind.summary = () => {
  document.querySelectorAll(".mrow").forEach((r) => r.onclick = () => { state.filters.reportMonth = r.dataset.m; location.hash = "#/report"; });
  $("#py").onclick = () => { state.filters.year = shiftMonth(academicMonths(state.filters.year)[0], -12); render(); };
  $("#ny").onclick = () => { state.filters.year = shiftMonth(academicMonths(state.filters.year)[0], 12); render(); };
};

// ---------------------------------------------------------------- staff (teachers, administration, supervisors, workers)
const STAFF_CATS = [["مدرس", "المدرسون"], ["إداري", "الإداريون"], ["مراقب", "المراقبون"], ["عامل", "العمال"]];
const PAY_MODES = ["نقدًا", "Orange Money", "Moov Money", "تحويل بنكي"];
const SALARY_CATEGORY = "رواتب المعلمين";

function viewStaff() {
  const total = state.staff.filter((t) => (t.status || ACTIVE) === ACTIVE).reduce((a, t) => a + (t.salary || 0), 0);
  const section = ([cat, plural]) => {
    const list = state.staff.filter((t) => (t.category || "مدرس") === cat);
    if (!list.length) return "";
    return `<div class="panel"><h3>${plural} (${list.length})</h3><div class="table-wrap"><table><thead><tr>
      <th class="num">#</th><th>الاسم</th><th>الوظيفة</th><th>الهاتف</th>${cat === "مدرس" ? "<th>الحلقات</th><th class=\"num\">الطلاب</th>" : ""}
      <th class="num">الراتب الأساسي</th><th>طريقة الدفع</th><th>تاريخ التعيين</th><th>الحالة</th><th class="no-print"></th></tr></thead><tbody>
      ${list.map((t, i) => { const hs = state.halaqat.filter((h) => (h.teacher || "").trim() === (t.name || "").trim());
        const cnt = state.students.filter((s) => hs.some((h) => h.name === s.group) && (s.status || ACTIVE) === ACTIVE).length;
        return `<tr data-st="${t.id}" style="cursor:pointer" title="اضغط لفتح ملف الموظف"><td class="num">${i + 1}</td><td><span class="avatar">${safePhoto(t.photo) ? `<img src="${safePhoto(t.photo)}" alt="">` : ""}</span><b>${esc(t.name)}</b>${t.notes ? `<div class="muted" style="font-size:12px">${esc(t.notes)}</div>` : ""}</td>
        <td>${esc(t.function)}</td><td dir="ltr" style="text-align:right">${esc(t.phone)}</td>
        ${cat === "مدرس" ? `<td>${hs.map((h) => esc(h.name)).join("، ") || '<span class="muted">—</span>'}</td><td class="num">${hs.length ? cnt : ""}</td>` : ""}
        <td class="num">${num(t.salary)}</td><td>${esc(t.paymentMode)}</td><td>${esc(t.hireDate)}</td>
        <td><span class="chip ${(t.status || ACTIVE) === ACTIVE ? "ok" : "gray"}">${esc(t.status || ACTIVE)}</span></td>
        <td class="actions no-print"><button class="btn small outline">تعديل</button></td></tr>`; }).join("")}
      </tbody><tfoot><tr><td></td><td>المجموع</td><td colspan="${cat === "مدرس" ? 4 : 2}"></td><td class="num">${num(list.reduce((a, t) => a + (t.salary || 0), 0))}</td><td colspan="4"></td></tr></tfoot></table></div></div>`;
  };
  return `<h1>الموظفون</h1><div class="sub">المدرسون والإداريون والمراقبون والعمال</div>
  <div class="cards"><div class="card stat green"><div class="l">الموظفون النشطون</div><div class="v">${state.staff.filter((t) => (t.status || ACTIVE) === ACTIVE).length}</div></div>
  ${STAFF_CATS.map(([c, p]) => `<div class="card stat"><div class="l">${p}</div><div class="v">${state.staff.filter((t) => (t.category || "مدرس") === c).length}</div></div>`).join("")}
  <div class="card stat gold"><div class="l">مجموع الرواتب الشهرية</div><div class="v">${amt(total)}</div></div></div>
  <div class="toolbar"><button class="btn" id="adds">+ إضافة موظف</button><button class="btn outline" id="scards">🪪 بطاقات الموظفين</button><button class="btn outline no-print" onclick="window.print()">🖨️ طباعة</button></div>
  ${STAFF_CATS.map(section).join("") || '<div class="panel muted">لا يوجد موظفون بعد</div>'}`;
}
bind.staff = () => {
  $("#adds").onclick = () => staffForm({ category: "مدرس", status: ACTIVE, hireDate: today() });
  $("#scards").onclick = () => printStaffCards(state.staff.filter((t) => (t.status || ACTIVE) === ACTIVE));
  document.querySelectorAll("[data-st]").forEach((b) => b.onclick = () => staffForm(state.staff.find((t) => t.id === b.dataset.st)));
};
function staffForm(t) {
  openModal(`<h3>${t.id ? "ملف الموظف" : "موظف جديد"}</h3>
    ${photoPickerHtml(t.photo)}
    <label>الاسم الكامل</label><input id="n" value="${esc(t.name)}">
    <div class="row2"><div><label>الفئة</label><select id="c">${STAFF_CATS.map(([c]) => `<option ${t.category === c ? "selected" : ""}>${c}</option>`).join("")}</select></div>
    <div><label>الوظيفة</label><input id="f" value="${esc(t.function)}" placeholder="مدرس الحلقة، سكرتير، طبّاخة…"></div></div>
    <div class="row2"><div><label>الهاتف</label><input id="ph" dir="ltr" value="${esc(t.phone)}"></div>
    <div><label>الراتب الأساسي</label><input id="sa" type="number" min="0" value="${t.salary || ""}"></div></div>
    <div class="row2"><div><label>طريقة الدفع</label><select id="pm"><option value=""></option>${PAY_MODES.map((m) => `<option ${t.paymentMode === m ? "selected" : ""}>${m}</option>`).join("")}</select></div>
    <div><label>الحالة</label><select id="st"><option ${t.status !== "متوقف" ? "selected" : ""}>نشط</option><option ${t.status === "متوقف" ? "selected" : ""}>متوقف</option></select></div></div>
    <div class="row2"><div><label>تاريخ التعيين</label><input id="hd" type="date" value="${esc(t.hireDate)}"></div>
    <div><label>تاريخ التوقف عن العمل</label><input id="cd" type="date" value="${esc(t.cessationDate)}"></div></div>
    <label>ملاحظات (الاسم بالفرنسية، المؤهل…)</label><input id="no" value="${esc(t.notes)}">
    <div class="modal-actions"><button class="btn" id="save">حفظ</button><button class="btn outline" id="cancel">إلغاء</button>
    ${t.id ? '<button class="btn outline" id="card">🪪 البطاقة</button><button class="btn danger" id="del">حذف</button>' : ""}</div>`, (b) => {
    const v = (id) => b.querySelector("#" + id).value.trim();
    const getPhoto = bindPhotoPicker(b);
    b.querySelector("#card") && (b.querySelector("#card").onclick = () => { const p = getPhoto();
      closeModal(); printStaffCards([{ ...t, photo: p === undefined ? t.photo : p }]); });
    b.querySelector("#cancel").onclick = closeModal;
    b.querySelector("#del") && (b.querySelector("#del").onclick = () => confirmBox(`حذف ملف «${t.name}»؟ تبقى رواتبه المسجلة. يُفضَّل تحديد تاريخ التوقف بدل الحذف.`, () =>
      deleteDoc(doc(db, "teachers", t.id)).then(() => { audit("حذف معلم", t.name); toast("تم حذف الموظف"); }).catch(fail)));
    b.querySelector("#save").onclick = () => {
      if (!v("n")) { toast("الاسم مطلوب"); return; }
      const ref = t.id ? doc(db, "teachers", t.id) : doc(collection(db, "teachers"));
      const status = v("cd") ? "متوقف" : v("st");
      const data = { name: v("n"), category: v("c"), function: v("f"), phone: v("ph"), salary: +v("sa") || 0, paymentMode: v("pm"),
        status, hireDate: v("hd"), cessationDate: v("cd"), notes: v("no"), updatedAt: new Date() };
      const photo = getPhoto(); if (photo !== undefined) data.photo = photo;
      setDoc(ref, data, { merge: true })
        .then(() => { if (!t.id) audit("إضافة معلم", v("n")); toast("تم حفظ بيانات الموظف"); }).catch(fail);
      closeModal();
    };
  });
}

// ---------------------------------------------------------------- payroll (same rules as the app)
// net = base − advance; received − net = withdrawn from (−) / left in (+) the deposit held by the administration.
function viewPayroll() {
  const m = state.filters.payMonth;
  const year = academicMonths(m);
  const byId = {}; state.payroll.filter((p) => p.month === m).forEach((p) => { byId[p.staffId] = p; });
  const staff = state.staff.filter((t) => ((t.status || ACTIVE) === ACTIVE && (!t.hireDate || t.hireDate.slice(0, 7) <= m)) || byId[t.id]);
  const T = { base: 0, adv: 0, net: 0, rec: 0 };
  const rows = (cat, plural) => {
    const list = staff.filter((t) => (t.category || "مدرس") === cat); if (!list.length) return "";
    const st = { base: 0, adv: 0, net: 0, rec: 0 };
    const body = list.map((t) => { const p = byId[t.id]; const base = p?.base ?? t.salary ?? 0, adv = p?.advance || 0, net = base - adv, rec = p?.received || 0;
      st.base += base; st.adv += adv; st.net += net; st.rec += p ? rec : 0;
      const ch = p ? net - rec : 0;
      return `<tr class="clickable" data-pay="${t.id}" style="cursor:pointer"><td><b>${esc(t.name)}</b><div class="muted" style="font-size:12px">${esc(t.function)}</div></td>
        <td class="num">${num(base)}</td><td class="num">${adv ? num(adv) : "—"}</td><td class="num"><b>${num(net)}</b></td>
        <td class="num">${p ? num(rec) : '<span class="chip no">لم يُسجَّل</span>'}</td>
        <td class="num" style="color:${ch > 0 ? "#8a6d00" : ch < 0 ? "var(--red)" : "inherit"}">${p ? signed(ch) : ""}</td>
        <td>${esc(p?.receivedDate || "")}</td><td>${esc(p?.paymentMode || t.paymentMode || "")}</td></tr>`; }).join("");
    T.base += st.base; T.adv += st.adv; T.net += st.net; T.rec += st.rec;
    return `<tr><td colspan="8" style="background:#f7f5ec;font-weight:800;color:var(--green)">${plural}</td></tr>${body}
      <tr style="font-weight:700;background:#fafafa"><td>مجموع ${plural}</td><td class="num">${num(st.base)}</td><td class="num">${num(st.adv)}</td><td class="num">${num(st.net)}</td><td class="num">${num(st.rec)}</td><td colspan="3"></td></tr>`;
  };
  const table = STAFF_CATS.map(([c, p]) => rows(c, p)).join("");
  const yp = state.payroll.filter((p) => p.month >= year[0] && p.month <= year[11]);
  const deposits = state.staff.map((t) => { const mine = yp.filter((p) => p.staffId === t.id);
    const due = mine.reduce((a, p) => a + (p.base || 0) - (p.advance || 0), 0), got = mine.reduce((a, p) => a + (p.received || 0), 0);
    return { t, due, got, bal: due - got }; });
  return `<h1>الرواتب</h1><div class="sub">${monthName(m)} — اضغط على اسم الموظف لتسجيل راتبه أو تعديله</div>
  <div class="toolbar"><button class="btn outline small" id="ppm">◀</button><b>${monthName(m)}</b><button class="btn outline small" id="npm">▶</button>
    <button class="btn outline no-print" onclick="window.print()">🖨️ طباعة كشف الرواتب</button></div>
  <div class="cards"><div class="card stat"><div class="l">الرواتب الأساسية</div><div class="v">${amt(T.base)}</div></div>
    <div class="card stat gold"><div class="l">السلف</div><div class="v">${amt(T.adv)}</div></div>
    <div class="card stat"><div class="l">صافي الرواتب</div><div class="v">${amt(T.net)}</div></div>
    <div class="card stat green"><div class="l">المستلم فعلًا</div><div class="v">${amt(T.rec)}</div></div>
    <div class="card stat red"><div class="l">لم يُسجَّل بعد</div><div class="v">${staff.filter((t) => !byId[t.id]).length}</div></div></div>
  <div class="panel"><h3>كشف رواتب ${monthName(m)}</h3><div class="table-wrap"><table><thead><tr><th>الاسم</th><th class="num">الراتب الأساسي</th><th class="num">السلفة</th>
    <th class="num">صافي الراتب</th><th class="num">المستلم فعلًا</th><th class="num">المتروك (+) / المسحوب (−)</th><th>تاريخ الاستلام</th><th>طريقة الدفع</th></tr></thead>
    <tbody>${table || '<tr><td colspan="8" class="muted">لا يوجد موظفون — أضفهم من صفحة «الموظفون»</td></tr>'}</tbody>
    <tfoot><tr><td>المجموع العام</td><td class="num">${num(T.base)}</td><td class="num">${num(T.adv)}</td><td class="num">${num(T.net)}</td><td class="num">${num(T.rec)}</td><td colspan="3"></td></tr></tfoot></table></div></div>
  <div class="panel"><h3>الرواتب المتروكة أمانةً لدى الإدارة — العام الدراسي ${yearLabel(m)}</h3><div class="table-wrap"><table><thead><tr><th>الاسم</th>
    <th class="num">مجموع المستحق</th><th class="num">مجموع ما استلمه</th><th class="num">الرصيد لدى الإدارة</th></tr></thead><tbody>
    ${deposits.map((d) => `<tr><td>${esc(d.t.name)}</td><td class="num">${num(d.due)}</td><td class="num">${num(d.got)}</td>
      <td class="num" style="color:${d.bal > 0 ? "#8a6d00" : "inherit"}"><b>${num(d.bal)}</b></td></tr>`).join("")}</tbody>
    <tfoot><tr><td>المجموع</td><td class="num">${num(deposits.reduce((a, d) => a + d.due, 0))}</td><td class="num">${num(deposits.reduce((a, d) => a + d.got, 0))}</td>
    <td class="num">${num(deposits.reduce((a, d) => a + d.bal, 0))}</td></tr></tfoot></table></div></div>`;
}
bind.payroll = () => {
  $("#ppm").onclick = () => { state.filters.payMonth = shiftMonth(state.filters.payMonth, -1); render(); };
  $("#npm").onclick = () => { state.filters.payMonth = shiftMonth(state.filters.payMonth, 1); render(); };
  document.querySelectorAll("[data-pay]").forEach((r) => r.onclick = () => payrollForm(state.staff.find((t) => t.id === r.dataset.pay), state.filters.payMonth));
};
function payrollForm(t, m) {
  const id = `${m}_${t.id}`; const p = state.payroll.find((x) => x.id === id);
  const base0 = p?.base ?? t.salary ?? 0, adv0 = p?.advance || 0;
  openModal(`<h3>راتب ${esc(t.name)} — ${monthName(m)}</h3>
    <div class="row2"><div><label>الراتب الأساسي</label><input id="b" type="number" min="0" value="${base0 || ""}"></div>
    <div><label>السلفة (تُخصم)</label><input id="a" type="number" min="0" value="${adv0 || ""}"></div></div>
    <div id="netline" style="margin-top:8px;font-weight:700;color:var(--green)"></div>
    <div class="row2"><div><label>المبلغ المستلم فعلًا</label><input id="r" type="number" min="0" value="${p ? p.received : ""}" placeholder="فارغ = الصافي كاملًا"></div>
    <div><label>تاريخ الاستلام</label><input id="d" type="date" value="${esc(p?.receivedDate || today())}"></div></div>
    <label>طريقة الدفع</label><select id="pm"><option value=""></option>${PAY_MODES.map((x) => `<option ${(p?.paymentMode || t.paymentMode) === x ? "selected" : ""}>${x}</option>`).join("")}</select>
    <div id="depline" class="muted" style="margin-top:8px"></div>
    <div class="modal-actions"><button class="btn" id="save">حفظ</button><button class="btn outline" id="cancel">إلغاء</button>
    ${p ? '<button class="btn danger" id="del">حذف سجل هذا الشهر</button>' : ""}</div>`, (b) => {
    const val = (k) => +b.querySelector("#" + k).value || 0;
    const upd = () => { const net = val("b") - val("a"); const rRaw = b.querySelector("#r").value; const r = rRaw === "" ? net : +rRaw;
      b.querySelector("#netline").textContent = `صافي الراتب: ${money(net)}`;
      const ch = net - r; b.querySelector("#depline").textContent = ch > 0 ? `سيُترك أمانةً لدى الإدارة: ${money(ch)}` : ch < 0 ? `سيُسحب من الأمانة: ${money(-ch)}` : ""; };
    ["b", "a", "r"].forEach((k) => b.querySelector("#" + k).oninput = upd); upd();
    b.querySelector("#cancel").onclick = closeModal;
    b.querySelector("#del") && (b.querySelector("#del").onclick = () => confirmBox(`حذف راتب ${t.name} لشهر ${monthName(m)}؟`, async () => {
      try { const batch = writeBatch(db); batch.delete(doc(db, "payroll", id)); batch.delete(doc(db, "expenses", "salary_" + id)); await batch.commit();
        audit("حذف راتب", `${t.name} — ${monthName(m)}`); toast("حُذف سجل الراتب"); } catch (e) { fail(e); } }));
    b.querySelector("#save").onclick = async () => {
      const base = val("b"), advance = val("a"); if (base <= 0) { toast("أدخل الراتب الأساسي"); return; }
      const rRaw = b.querySelector("#r").value; const received = rRaw === "" ? Math.max(0, base - advance) : +rRaw;
      const date = b.querySelector("#d").value || today(), mode = b.querySelector("#pm").value;
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, "payroll", id), { staffId: t.id, name: t.name, month: m, base, advance, received, receivedDate: date,
          paymentMode: mode, recordedBy: state.profile?.name || "", updatedAt: new Date() });
        const cash = advance + received;  // cash actually paid → mirrored as an expense (same as the app)
        if (cash > 0) batch.set(doc(db, "expenses", "salary_" + id), { category: SALARY_CATEGORY, amount: cash, date, month: date.slice(0, 7),
          note: `راتب ${t.name} — ${monthName(m)}`, teacherId: t.id, salaryMonth: m, recordedBy: state.profile?.name || "", updatedAt: new Date() });
        else batch.delete(doc(db, "expenses", "salary_" + id));
        await batch.commit();
        const left = base - advance - received;
        audit("راتب", `${t.name} — ${monthName(m)}: أساسي ${money(base)}، سلفة ${money(advance)}، مستلم ${money(received)}` +
          (left > 0 ? `، متروك أمانة ${money(left)}` : left < 0 ? `، مسحوب من الأمانة ${money(-left)}` : ""));
        toast(`حُفظ راتب ${t.name}`); closeModal();
      } catch (e) { fail(e); }
    };
  });
}

if (LANG === "fr") startFrench();   // after everything is defined: translate the page and whatever is drawn later
