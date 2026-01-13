// --- helpers de tiempo: "hh:mm:ss" o "mm:ss" -> segundos ---
function parseHMS(str) {
  if (!str) return null;
  const s = String(str).trim();
  if (!s) return null;

  const parts = s.split(":").map((p) => p.trim());
  if (parts.some((p) => p === "" || isNaN(p))) return null;

  if (parts.length === 2) {
    // mm:ss
    const mm = Number(parts[0]);
    const ss = Number(parts[1]);
    if (mm < 0 || ss < 0 || ss >= 60) return null;
    return mm * 60 + ss;
  }

  if (parts.length === 3) {
    // hh:mm:ss
    const hh = Number(parts[0]);
    const mm = Number(parts[1]);
    const ss = Number(parts[2]);
    if (hh < 0 || mm < 0 || ss < 0 || mm >= 60 || ss >= 60) return null;
    return hh * 3600 + mm * 60 + ss;
  }

  return null;
}

function formatHMS(totalSeconds) {
  if (totalSeconds == null || !isFinite(totalSeconds) || totalSeconds < 0) return "—";
  const s = Math.round(totalSeconds);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (hh > 0) return `${hh}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  return `${mm}:${String(ss).padStart(2, "0")}`;
}

function formatPace(secondsPerKm) {
  if (secondsPerKm == null || !isFinite(secondsPerKm) || secondsPerKm <= 0) return "—";
  const s = Math.round(secondsPerKm);
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

function round(n, digits = 2) {
  if (n == null || !isFinite(n)) return null;
  const p = Math.pow(10, digits);
  return Math.round(n * p) / p;
}

// MET aproximado por velocidad (km/h).
// Nota: esto es una aproximación simple para demo.
// Si queréis más fino, se puede mapear a entradas del Compendium.
function metFromSpeed(speedKmh) {
  if (!isFinite(speedKmh) || speedKmh <= 0) return null;

  // escalones suaves
  if (speedKmh < 8) return 8.3; // trote suave
  if (speedKmh < 9.7) return 9.8;
  if (speedKmh < 11.3) return 11.0;
  if (speedKmh < 12.9) return 11.8;
  if (speedKmh < 14.5) return 12.8;
  if (speedKmh < 16.1) return 14.5;
  return 16.0; // rápido
}

function caloriesSimple(weightKg, distanceKm, sex) {
  if (!isFinite(weightKg) || !isFinite(distanceKm) || weightKg <= 0 || distanceKm <= 0) return null;
  // regla rápida: ~1 kcal por kg por km
  let kcal = weightKg * distanceKm;
  // ajuste opcional muy ligero (si se quiere)
  if (sex === "M") kcal *= 0.95;
  return kcal;
}

function caloriesMET(weightKg, totalSeconds, speedKmh, sex) {
  if (!isFinite(weightKg) || !isFinite(totalSeconds) || weightKg <= 0 || totalSeconds <= 0) return null;

  const met = metFromSpeed(speedKmh);
  if (!met) return null;

  // kcal/min = MET * 3.5 * kg / 200
  // Fuente habitual en calculadoras fitness
  const kcalPerMin = (met * 3.5 * weightKg) / 200;
  const minutes = totalSeconds / 60;
  let kcal = kcalPerMin * minutes;

  // ajuste opcional ligero
  if (sex === "M") kcal *= 0.95;

  return kcal;
}

// --- UI ---
const $ = (id) => document.getElementById(id);

function setMsg(text) {
  $("msg").textContent = text || "";
}

function setOut({ distanceKm, timeSec, paceSecPerKm, speedKmh, calories }) {
  $("outDistance").textContent = distanceKm && isFinite(distanceKm) ? `${round(distanceKm, 2)} km` : "—";
  $("outTime").textContent = timeSec && isFinite(timeSec) ? formatHMS(timeSec) : "—";
  $("outPace").textContent =
    paceSecPerKm && isFinite(paceSecPerKm) ? `${formatPace(paceSecPerKm)} min/km` : "—";
  $("outSpeed").textContent = speedKmh && isFinite(speedKmh) ? `${round(speedKmh, 2)} km/h` : "—";
  $("outCalories").textContent = calories && isFinite(calories) ? `${Math.round(calories)} kcal` : "—";
}

/* ---------------- I18N ---------------- */

let I18N = {};
let currentLang = "es";

function detectLang() {
  const saved = localStorage.getItem("lang");
  if (saved) return saved;
  const nav = (navigator.language || "es").toLowerCase();
  return nav.startsWith("en") ? "en" : "es";
}

async function loadLang(lang) {
  const res = await fetch(`./i18n/${lang}.json`);
  if (!res.ok) throw new Error("No se pudo cargar el idioma: " + lang);
  I18N = await res.json();
  currentLang = lang;
  localStorage.setItem("lang", lang);
  applyTranslations();
}

function t(key, vars = {}) {
  const raw = I18N[key] ?? key;
  return raw.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

function applyTranslations() {
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    el.textContent = t(key);
  });

  // (Opcional futuro) placeholders:
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    el.setAttribute("placeholder", t(key));
  });
}

/* ---------------- CORE ---------------- */

function calculate() {
  setMsg("");

  const D = Number($("distance").value); // km (puede ser NaN)
  const T = parseHMS($("time").value); // segundos o null
  const P = parseHMS($("pace").value); // segundos/km o null
  const W = Number($("weight").value); // kg (puede ser NaN)
  const sex = $("sex").value; // "H" | "M" | ""
  const calMode = $("calMode").value; // "simple" | "met"

  const hasD = isFinite(D) && D > 0;
  const hasT = T != null && isFinite(T) && T > 0;
  const hasP = P != null && isFinite(P) && P > 0;

  // Necesitamos al menos 2 de 3
  const count = [hasD, hasT, hasP].filter(Boolean).length;
  if (count < 2) {
    setOut({ distanceKm: null, timeSec: null, paceSecPerKm: null, speedKmh: null, calories: null });
    setMsg(t("msg.needTwo"));
    return;
  }

  let distanceKm = hasD ? D : null;
  let timeSec = hasT ? T : null;
  let paceSecPerKm = hasP ? P : null;

  // Fórmulas base:
  // P = T / D
  // T = D * P
  // D = T / P
  if (!hasP) paceSecPerKm = timeSec / distanceKm;
  if (!hasT) timeSec = distanceKm * paceSecPerKm;
  if (!hasD) distanceKm = timeSec / paceSecPerKm;

  // velocidad: V = 3600 / P  (P en seg/km)
  const speedKmh = 3600 / paceSecPerKm;

  // calorías
  let calories = null;
  if (isFinite(W) && W > 0) {
    if (calMode === "simple") {
      calories = caloriesSimple(W, distanceKm, sex);
    } else {
      calories = caloriesMET(W, timeSec, speedKmh, sex);
    }
  }

  setOut({ distanceKm, timeSec, paceSecPerKm, speedKmh, calories });

  // Mensajito útil (i18n)
  const missingKey = !hasD ? "field.distance" : !hasT ? "field.time" : !hasP ? "field.pace" : null;
  if (missingKey) {
    setMsg(t("msg.calculated", { field: t(missingKey) }));
  }
}

function clearAll() {
  $("distance").value = "";
  $("time").value = "";
  $("pace").value = "";
  $("weight").value = "";
  $("sex").value = "";
  $("calMode").value = "simple";
  setMsg("");
  setOut({ distanceKm: null, timeSec: null, paceSecPerKm: null, speedKmh: null, calories: null });
}

/* ---------------- THEME ---------------- */

function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("theme", theme);
  updateThemeButton(theme);
}

function getCurrentTheme() {
  return document.documentElement.getAttribute("data-theme") || "light";
}

function updateThemeButton(theme) {
  const btn = document.getElementById("themeToggle");
  if (!btn) return;
  btn.textContent = theme === "dark" ? "☀️" : "🌙";
  btn.title = theme === "dark" ? "Cambiar a claro" : "Cambiar a oscuro";
}

/* ---------------- INIT ---------------- */

$("btnCalc")?.addEventListener("click", calculate);
$("btnClear")?.addEventListener("click", clearAll);

// UX: recalcular al teclear (suave)
["distance", "time", "pace", "weight", "sex", "calMode"].forEach((id) => {
  $(id)?.addEventListener("input", () => {
    calculate();
  });
});

// Theme toggle
document.getElementById("themeToggle")?.addEventListener("click", () => {
  const next = getCurrentTheme() === "dark" ? "light" : "dark";
  setTheme(next);
});

// Sigue el cambio del sistema si el usuario NO eligió tema
const mq = window.matchMedia("(prefers-color-scheme: dark)");
mq.addEventListener("change", (e) => {
  const saved = localStorage.getItem("theme");
  if (saved) return;
  document.documentElement.setAttribute("data-theme", e.matches ? "dark" : "light");
  updateThemeButton(getCurrentTheme());
});

// Init idioma
const langSelect = document.getElementById("langSelect");
if (langSelect) {
  const initial = detectLang();
  langSelect.value = initial;
  loadLang(initial).catch(() => loadLang("es"));

  langSelect.addEventListener("change", (e) => {
    loadLang(e.target.value).catch(console.error);
  });
} else {
  loadLang(detectLang()).catch(() => loadLang("es"));
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(console.error);
  });
}

// Estado inicial
clearAll();
updateThemeButton(getCurrentTheme());
