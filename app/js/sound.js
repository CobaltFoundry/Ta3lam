// المؤثرات الصوتية وأجواء الخلفية (WebAudio). لا يبدأ شيء قبل أول لمسة، وأي فشل صوتي يُتجاهل.
const KEY_FX = "ta3lam.sound", KEY_AMB = "ta3lam.ambient";
export const AMBIENTS = ["off", "rain", "day", "night", "fire", "music"];
const VOL = { tap: 0.35, page: 0.45, open: 0.5, close: 0.5, correct: 0.7, wrong: 0.5, match: 0.6, pass: 0.65, fail: 0.45 };
const AMB_VOL = { rain: 0.22, day: 0.3, night: 0.22, fire: 0.3, music: 0.2 };

const read = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* التخزين غير متاح */ } };

let fxOn = read(KEY_FX, "on") !== "off";
let amb = AMBIENTS.includes(read(KEY_AMB, "off")) ? read(KEY_AMB, "off") : "off";
let ctx = null, ambNode = null, ambWanted = 0;
const cache = new Map();

export const soundOn = () => fxOn;
export const ambient = () => amb;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) try { ctx = new AC(); } catch { /* غير مدعوم */ }
  }
  return ctx;
}

function buffer(name) {
  if (!cache.has(name)) {
    cache.set(name, fetch(`sounds/${name}.mp3`)
      .then((r) => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); })
      .then((b) => new Promise((res, rej) => audio().decodeAudioData(b, res, rej)))
      .catch(() => { cache.delete(name); return null; }));
  }
  return cache.get(name);
}

function source(buf, volume) {
  const src = ctx.createBufferSource(), gain = ctx.createGain();
  src.buffer = buf; gain.gain.value = volume;
  src.connect(gain).connect(ctx.destination);
  return src;
}

export async function play(name) {
  if (!fxOn || !audio() || document.hidden) return;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  const at = Date.now();
  const buf = await buffer(name);
  if (!buf || Date.now() - at > 600) return; // تأخر التحميل: صوت متأخر أسوأ من لا شيء
  try { source(buf, VOL[name] ?? 0.55).start(); } catch { /* تجاهل */ }
}

async function startAmbient() {
  const mine = ++ambWanted;
  if (ambNode) { try { ambNode.stop(); } catch { /* متوقف */ } ambNode = null; }
  if (amb === "off" || !audio()) return;
  const buf = await buffer(`amb-${amb}`);
  if (!buf || mine !== ambWanted) return;
  const src = source(buf, AMB_VOL[amb]);
  src.loop = true;
  src.loopStart = 0.06; src.loopEnd = Math.max(1, buf.duration - 0.06); // يتخطى حشو mp3 عند الوصل
  src.start();
  ambNode = src;
}

export function setSound(on) { fxOn = on; write(KEY_FX, on ? "on" : "off"); }
export function setAmbient(name) {
  if (!AMBIENTS.includes(name)) return;
  amb = name; write(KEY_AMB, name);
  audio()?.resume().catch(() => {});
  startAmbient();
}

/** يُستدعى مرة عند الإقلاع: يفتح الصوت عند أول لمسة، ويوقفه في الخلفية */
export function initSound() {
  const unlock = () => {
    if (!fxOn && amb === "off") return;
    if (!audio()) return;
    ctx.resume().catch(() => {});
    if (amb !== "off" && !ambNode) startAmbient();
    if (fxOn) ["tap", "correct", "wrong", "match"].forEach(buffer);
  };
  document.addEventListener("pointerdown", unlock, { capture: true });
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
  });
  // نقرة خفيفة لكل زر ليس له صوت خاص
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("button");
    if (b && !b.disabled && !b.closest("[data-quiet]") && b.id !== "check-btn" && !b.classList.contains("node") && !b.classList.contains("m-item")) play("tap");
  }, { capture: true });
}
