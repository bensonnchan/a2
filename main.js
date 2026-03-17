/* Ninja Français: 詞彙斬擊者
 * Vanilla JS + HTML5 Canvas
 */

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const uiMission = document.getElementById('mission');
const uiScore = document.getElementById('score');
const uiLives = document.getElementById('lives');
const uiCombo = document.getElementById('combo');

const overlay = document.getElementById('overlay');
const finalScore = document.getElementById('final');
const restartBtn = document.getElementById('restart');

const tipsOverlay = document.getElementById('tipsOverlay');
const tipsBtn = document.getElementById('tipsBtn');
const tipsClose = document.getElementById('tipsClose');
const tipsList = document.getElementById('tipsList');

const bgBtn = document.getElementById('bgBtn');
const bgResetBtn = document.getElementById('bgResetBtn');
const bgFile = document.getElementById('bgFile');

const rand = (min, max) => Math.random() * (max - min) + min;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const GRACE_SEC = 20;

const STORAGE_BG_KEY = 'ninja_francais_bg_v1';
const STORAGE_TILE_KEY = 'ninja_francais_tile_v1';

// ------------------------------
// Optional image assets (drop files into ./img)
// ------------------------------

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

async function loadFirstImage(candidates) {
  for (const src of candidates) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const img = await loadImage(src);
      return { src, img };
    } catch {
      // try next
    }
  }
  return null;
}

const assets = {
  bg: null,
  tile: null,
  mascot: null,
};

function setAssetImage(kind, img) {
  if (kind !== 'bg' && kind !== 'tile') return;
  assets[kind] = img;
}

function safeGetStorage(key) {
  try {
    return window.localStorage ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetStorage(key, value) {
  try {
    if (!window.localStorage) return false;
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveStorage(key) {
  try {
    if (!window.localStorage) return false;
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

async function fileToCompressedDataUrl(file, { maxSide = 1920, quality = 0.85 } = {}) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return null;

    const scale = Math.min(1, maxSide / Math.max(w, h));
    const outW = Math.max(1, Math.round(w * scale));
    const outH = Math.max(1, Math.round(h * scale));

    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const cctx = c.getContext('2d');
    if (!cctx) return null;
    cctx.drawImage(img, 0, 0, outW, outH);

    // JPEG keeps size reasonable for localStorage.
    return c.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function setAssetFromFile(kind, file) {
  if (kind !== 'bg' && kind !== 'tile') return;
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    setAssetImage(kind, img);
  } finally {
    URL.revokeObjectURL(url);
  }

  const dataUrl = await fileToCompressedDataUrl(file, {
    maxSide: kind === 'bg' ? 1920 : 1024,
    quality: kind === 'bg' ? 0.85 : 0.9,
  });
  if (!dataUrl) return;

  // Avoid blowing up storage; ~4.5MB-ish safety (base64 overhead included).
  if (dataUrl.length > 4_500_000) return;
  safeSetStorage(kind === 'bg' ? STORAGE_BG_KEY : STORAGE_TILE_KEY, dataUrl);
}

function initBackgroundPicker() {
  if (!bgBtn || !bgFile) return;

  bgBtn.addEventListener('click', () => {
    // reset value so selecting the same file triggers change
    bgFile.value = '';
    bgFile.click();
  });

  bgFile.addEventListener('change', async () => {
    const file = bgFile.files && bgFile.files[0];
    if (!file) return;
    await setAssetFromFile('bg', file);
  });

  if (bgResetBtn) {
    bgResetBtn.addEventListener('click', () => {
      safeRemoveStorage(STORAGE_BG_KEY);
      // Reload so the default ./img/bg.* gets picked up cleanly.
      window.location.reload();
    });
  }
}

// Fire-and-forget asset loading (works even when files are absent)
;(async () => {
  // 1) Prefer user-selected (persisted) assets
  const savedBg = safeGetStorage(STORAGE_BG_KEY);
  if (savedBg) {
    try {
      assets.bg = await loadImage(savedBg);
    } catch {
      // ignore; fall back to bundled files
    }
  }

  const savedTile = safeGetStorage(STORAGE_TILE_KEY);
  if (savedTile) {
    try {
      assets.tile = await loadImage(savedTile);
    } catch {
      // ignore
    }
  }

  // 2) Fall back to ./img/* defaults
  const bg = await loadFirstImage([
    './img/bg.svg',
    './img/bg.png',
    './img/bg.jpg',
    './img/background.svg',
    './img/background.png',
    './img/background.jpg',
  ]);
  if (!assets.bg && bg) assets.bg = bg.img;

  const mascot = await loadFirstImage([
    './img/mascot.svg',
    './img/mascot.png',
    './img/mascot.jpg',
    './img/character.svg',
    './img/character.png',
    './img/character.jpg',
  ]);
  if (mascot) assets.mascot = mascot.img;

  const tile = await loadFirstImage([
    './img/tile.svg',
    './img/tile.png',
    './img/tile.jpg',
    './img/board.svg',
    './img/board.png',
    './img/board.jpg',
  ]);
  if (!assets.tile && tile) assets.tile = tile.img;
})();

// Drag & drop: drop images onto the canvas to set background / tile.
// - Default: background
// - If filename contains 'tile'/'board' OR holding Shift while dropping: tile
function initDragDropImages() {
  const prevent = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  window.addEventListener('dragenter', prevent);
  window.addEventListener('dragover', prevent);
  window.addEventListener('dragleave', prevent);

  window.addEventListener('drop', async (e) => {
    prevent(e);

    const dt = e.dataTransfer;
    if (!dt || !dt.files || dt.files.length === 0) return;

    const files = Array.from(dt.files).filter(f => (f.type || '').startsWith('image/'));
    if (files.length === 0) return;

    for (const file of files.slice(0, 3)) {
      const name = (file.name || '').toLowerCase();
      const isTile = e.shiftKey || name.includes('tile') || name.includes('board');
      const kind = isTile ? 'tile' : 'bg';

      // eslint-disable-next-line no-await-in-loop
      await setAssetFromFile(kind, file);
    }
  });
}

initDragDropImages();
initBackgroundPicker();

function nowMs() {
  return performance.now();
}

function elapsedSinceStartSec() {
  return (nowMs() - game.startedAt) / 1000;
}

function resize() {
  const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', resize, { passive: true });
resize();

// ------------------------------
// French data (vocab pools)
// ------------------------------

const nounsEasy = [
  { word: 'pomme', gender: 'F' },
  { word: 'voiture', gender: 'F' },
  { word: 'maison', gender: 'F' },
  { word: 'table', gender: 'F' },
  { word: 'chaise', gender: 'F' },
  { word: 'porte', gender: 'F' },
  { word: 'fenêtre', gender: 'F' },
  { word: 'école', gender: 'F' },
  { word: 'ville', gender: 'F' },
  { word: 'route', gender: 'F' },
  { word: 'famille', gender: 'F' },
  { word: 'musique', gender: 'F' },
  { word: 'langue', gender: 'F' },
  { word: 'histoire', gender: 'F' },
  { word: 'idée', gender: 'F' },
  { word: 'photo', gender: 'F' },
  { word: 'mer', gender: 'F' },
  { word: 'montagne', gender: 'F' },
  { word: 'nuit', gender: 'F' },
  { word: 'journée', gender: 'F' },
  { word: 'question', gender: 'F' },
  { word: 'réponse', gender: 'F' },
  { word: 'chance', gender: 'F' },
  { word: 'minute', gender: 'F' },
  { word: 'heure', gender: 'F' },

  { word: 'fleur', gender: 'F' },
  { word: 'bouteille', gender: 'F' },
  { word: 'valise', gender: 'F' },
  { word: 'clé', gender: 'F' },
  { word: 'lettre', gender: 'F' },
  { word: 'carte', gender: 'F' },
  { word: 'plage', gender: 'F' },
  { word: 'forêt', gender: 'F' },
  { word: 'cuisine', gender: 'F' },
  { word: 'salle', gender: 'F' },
  { word: 'piscine', gender: 'F' },
  { word: 'fête', gender: 'F' },
  { word: 'couleur', gender: 'F' },
  { word: 'étoile', gender: 'F' },
  { word: 'lumière', gender: 'F' },
  { word: 'voix', gender: 'F' },
  { word: 'météo', gender: 'F' },
  { word: 'lecture', gender: 'F' },
  { word: 'science', gender: 'F' },
  { word: 'nourriture', gender: 'F' },
  { word: 'pierre', gender: 'F' },
  { word: 'guerre', gender: 'F' },
  { word: 'paix', gender: 'F' },
  { word: 'eau', gender: 'F' },
  { word: 'ligne', gender: 'F' },

  { word: 'chien', gender: 'M' },
  { word: 'chat', gender: 'M' },
  { word: 'garçon', gender: 'M' },
  { word: 'livre', gender: 'M' },
  { word: 'stylo', gender: 'M' },
  { word: 'soleil', gender: 'M' },
  { word: 'train', gender: 'M' },
  { word: 'boulanger', gender: 'M' },
  { word: 'fromage', gender: 'M' },
  { word: 'vin', gender: 'M' },
  { word: 'pain', gender: 'M' },
  { word: 'café', gender: 'M' },
  { word: 'temps', gender: 'M' },
  { word: 'jour', gender: 'M' },
  { word: 'soir', gender: 'M' },
  { word: 'monde', gender: 'M' },
  { word: 'bureau', gender: 'M' },
  { word: 'travail', gender: 'M' },
  { word: 'film', gender: 'M' },
  { word: 'musée', gender: 'M' },
  { word: 'parc', gender: 'M' },
  { word: 'pont', gender: 'M' },
  { word: 'papier', gender: 'M' },
  { word: 'téléphone', gender: 'M' },
  { word: 'ordinateur', gender: 'M' },

  { word: 'arbre', gender: 'M' },
  { word: 'bateau', gender: 'M' },
  { word: 'jardin', gender: 'M' },
  { word: 'journal', gender: 'M' },
  { word: 'avion', gender: 'M' },
  { word: 'hôtel', gender: 'M' },
  { word: 'restaurant', gender: 'M' },
  { word: 'chapeau', gender: 'M' },
  { word: 'cheval', gender: 'M' },
  { word: 'oiseau', gender: 'M' },
  { word: 'poisson', gender: 'M' },
  { word: 'médecin', gender: 'M' },
  { word: 'professeur', gender: 'M' },
  { word: 'carnet', gender: 'M' },
  { word: 'sac', gender: 'M' },
  { word: 'verre', gender: 'M' },
  { word: 'sel', gender: 'M' },
  { word: 'sucre', gender: 'M' },
  { word: 'beurre', gender: 'M' },
  { word: 'riz', gender: 'M' },
  { word: 'gâteau', gender: 'M' },
  { word: 'chocolat', gender: 'M' },
  { word: 'match', gender: 'M' },
  { word: 'pays', gender: 'M' },
  { word: 'cours', gender: 'M' },
];

// Harder / trickier nouns (more exceptions + less transparent endings)
const nounsHard = [
  // Feminine (tricky endings / exceptions)
  { word: 'image', gender: 'F' },
  { word: 'page', gender: 'F' },
  { word: 'cage', gender: 'F' },
  { word: 'rage', gender: 'F' },
  { word: 'main', gender: 'F' },
  { word: 'fin', gender: 'F' },
  { word: 'faim', gender: 'F' },
  { word: 'soif', gender: 'F' },
  { word: 'peur', gender: 'F' },
  { word: 'dent', gender: 'F' },
  { word: 'souris', gender: 'F' },
  { word: 'radio', gender: 'F' },
  { word: 'odeur', gender: 'F' },
  { word: 'douleur', gender: 'F' },
  { word: 'saveur', gender: 'F' },
  { word: 'vapeur', gender: 'F' },
  { word: 'valeur', gender: 'F' },
  { word: 'humeur', gender: 'F' },
  { word: 'erreur', gender: 'F' },
  { word: 'chanson', gender: 'F' },
  { word: 'raison', gender: 'F' },
  { word: 'recherche', gender: 'F' },
  { word: 'confiance', gender: 'F' },
  { word: 'habitude', gender: 'F' },
  { word: 'relation', gender: 'F' },
  { word: 'expérience', gender: 'F' },
  { word: 'possibilité', gender: 'F' },
  { word: 'difficulté', gender: 'F' },
  { word: 'qualité', gender: 'F' },
  { word: 'sécurité', gender: 'F' },
  { word: 'vérité', gender: 'F' },
  { word: 'justice', gender: 'F' },
  { word: 'conclusion', gender: 'F' },
  { word: 'solution', gender: 'F' },
  { word: 'réunion', gender: 'F' },
  { word: 'réalité', gender: 'F' },
  { word: 'œuvre', gender: 'F' },

  // Masculine (often mistaken as F because of -e / -ence / etc)
  { word: 'problème', gender: 'M' },
  { word: 'système', gender: 'M' },
  { word: 'thème', gender: 'M' },
  { word: 'programme', gender: 'M' },
  { word: 'modèle', gender: 'M' },
  { word: 'silence', gender: 'M' },
  { word: 'espace', gender: 'M' },
  { word: 'mystère', gender: 'M' },
  { word: 'paysage', gender: 'M' },
  { word: 'message', gender: 'M' },
  { word: 'visage', gender: 'M' },
  { word: 'village', gender: 'M' },
  { word: 'langage', gender: 'M' },
  { word: 'voyage', gender: 'M' },
  { word: 'courage', gender: 'M' },
  { word: 'chômage', gender: 'M' },
  { word: 'réseau', gender: 'M' },
  { word: 'cerveau', gender: 'M' },
  { word: 'secours', gender: 'M' },
  { word: 'choix', gender: 'M' },
  { word: 'détail', gender: 'M' },
  { word: 'accueil', gender: 'M' },
  { word: 'entretien', gender: 'M' },
  { word: 'examen', gender: 'M' },
  { word: 'événement', gender: 'M' },
  { word: 'succès', gender: 'M' },
  { word: 'séjour', gender: 'M' },
  { word: 'endroit', gender: 'M' },
  { word: 'argent', gender: 'M' },
  { word: 'sang', gender: 'M' },
  { word: 'printemps', gender: 'M' },
  { word: 'genou', gender: 'M' },
  { word: 'bijou', gender: 'M' },
  { word: 'œil', gender: 'M' },
  { word: 'kilomètre', gender: 'M' },
  { word: 'siècle', gender: 'M' },
  { word: 'génie', gender: 'M' },
  { word: 'accident', gender: 'M' },
  { word: 'aéroport', gender: 'M' },
];

const wordHistory = [];
const wordHistorySize = 10;

function pickFromPool(pool) {
  return pool[(Math.random() * pool.length) | 0];
}

function pickWord({ score = 0, elapsedSec = 0 } = {}) {
  // Difficulty ramp: easy -> hard gradually.
  // - First ~15s: 0% hard (warm-up)
  // - Then increase hard mix with BOTH time and score.
  const warmupSec = 15;
  const fullHardBySec = 120;
  const fullHardByScore = 1500;

  const timeRamp = clamp((elapsedSec - warmupSec) / Math.max(1, (fullHardBySec - warmupSec)), 0, 1);
  const scoreRamp = clamp(score / Math.max(1, fullHardByScore), 0, 1);
  const ramp = Math.max(timeRamp, scoreRamp);

  // Cap at 75% hard so it still has some breathing room.
  const hardProb = clamp(ramp * 0.75, 0, 0.75);
  const pool = Math.random() < hardProb ? nounsHard : nounsEasy;

  let picked = null;
  for (let i = 0; i < 6; i++) {
    const candidate = pickFromPool(pool);
    if (!wordHistory.includes(candidate.word)) {
      picked = candidate;
      break;
    }
    picked = candidate;
  }

  wordHistory.push(picked.word);
  if (wordHistory.length > wordHistorySize) wordHistory.shift();
  return picked;
}

// ------------------------------
// Audio (tiny WebAudio hits & BGM)
// ------------------------------

let audioCtx = null;
let bgmStarted = false;

function playPianoNote(freq, t0, duration) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const filter = audioCtx.createBiquadFilter();
  const gainParams = audioCtx.createGain();

  // "Piano/Kalimba" like sound
  osc.type = 'sine'; // very soft base 
  osc.frequency.setValueAtTime(freq, t0);

  // Soft attack, exponential decay for piano feel
  gainParams.gain.setValueAtTime(0, t0);
  gainParams.gain.linearRampToValueAtTime(0.15, t0 + 0.05); // slightly slower attack
  gainParams.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(freq * 3, t0);
  filter.frequency.exponentialRampToValueAtTime(freq, t0 + duration * 0.8);

  osc.connect(filter).connect(gainParams).connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.1);
}

function playDrum(t0, type) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  
  if (type === 'kick') {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, t0);
    osc.frequency.exponentialRampToValueAtTime(0.01, t0 + 0.1);
    gain.gain.setValueAtTime(0.5, t0);
    gain.gain.exponentialRampToValueAtTime(0.01, t0 + 0.1);
  } else if (type === 'snare') {
    osc.type = 'square';
    osc.frequency.setValueAtTime(250, t0);
    gain.gain.setValueAtTime(0.2, t0);
    gain.gain.exponentialRampToValueAtTime(0.01, t0 + 0.1);
  } else if (type === 'hihat') {
    const bufferSize = audioCtx.sampleRate * 0.05;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    const noiseFilter = audioCtx.createBiquadFilter();
    noiseFilter.type = 'highpass';
    noiseFilter.frequency.value = 5000;
    const noiseGain = audioCtx.createGain();
    noiseGain.gain.setValueAtTime(0.1, t0);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, t0 + 0.05);
    noise.connect(noiseFilter).connect(noiseGain).connect(audioCtx.destination);
    noise.start(t0);
    return; // Noise handled differently
  }

  osc.connect(gain).connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + 0.1);
}

function startBGM() {
  if (!audioCtx || bgmStarted) return;
  bgmStarted = true;

  // A more upbeat, lively, slightly faster melody (Ninja/Game style)
  // Notes are MIDI values: 60 = C4, 69 = A4
  const notes = [
    // Upbeat Melody (C minor pentatonic style)
    72, 0, 75, 72, 79, 0, 75, 0,
    72, 0, 70, 0, 67, 70, 72, 0,
    72, 0, 75, 72, 79, 0, 82, 0,
    79, 0, 75, 72, 75, 70, 72, 0
  ];
  
  const bassNotes = [
    60, 0, 0, 60, 0, 0, 60, 0,
    58, 0, 0, 58, 0, 0, 58, 0,
    60, 0, 0, 60, 0, 0, 60, 0,
    55, 0, 0, 55, 0, 0, 60, 0
  ];

  const tempo = 0.15; // Faster tempo, 16th notes
  
  let noteIndex = 0;
  let nextNoteTime = audioCtx.currentTime + 0.2;

  function scheduleBGM() {
    // Schedule ahead slightly to maintain perfect timing
    while (nextNoteTime < audioCtx.currentTime + 0.5) {
      if (!game.running) {
        bgmStarted = false;
        return; // stop if game over
      }

      const idx = noteIndex % notes.length;
      
      // Melody
      if (notes[idx] !== 0) {
        const freq = 440 * Math.pow(2, (notes[idx] - 69) / 12);
        playPianoNote(freq, nextNoteTime, 0.4); 
      }

      // Bass / Chords
      if (bassNotes[idx] !== 0) {
        const bassFreq = 440 * Math.pow(2, (bassNotes[idx] - 69) / 12);
        playPianoNote(bassFreq, nextNoteTime, 0.8);
      }
      
      // Basic Drum Beat
      if (idx % 2 === 0) playDrum(nextNoteTime, 'hihat'); // Hihats on 8ths
      if (idx % 8 === 0) playDrum(nextNoteTime, 'kick'); // Kick on beats 1 and 3
      if (idx % 8 === 4) playDrum(nextNoteTime, 'snare'); // Snare on beats 2 and 4

      noteIndex++;
      nextNoteTime += tempo;
    }
    // Loop interval
    setTimeout(scheduleBGM, 50);
  }
  
  scheduleBGM();
}

function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  startBGM(); // Start background music on user interaction
}

function playHit({ ok }) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  
  if (ok) {
    // Correct - satisfying "schhwiip" slash + splat
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    
    // Pitch sweep up for slicing feel
    osc.frequency.setValueAtTime(600, t0);
    osc.frequency.exponentialRampToValueAtTime(2000, t0 + 0.08);
    
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.6, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.01, t0 + 0.12);
    
    osc.connect(g).connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.15);
    
    // Add noise for the "juice" / "crunch" texturing
    const bufferSize = audioCtx.sampleRate * 0.12;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    
    const noiseFilter = audioCtx.createBiquadFilter();
    noiseFilter.type = 'highpass';
    noiseFilter.frequency.value = 1500;
    
    const noiseGain = audioCtx.createGain();
    noiseGain.gain.setValueAtTime(0.7, t0);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, t0 + 0.12);
    
    noise.connect(noiseFilter).connect(noiseGain).connect(audioCtx.destination);
    noise.start(t0);
  } else {
    // Wrong - "Bzzzt" error sound + dull thud
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, t0);
    osc.frequency.exponentialRampToValueAtTime(80, t0 + 0.25);
    
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.4, t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.01, t0 + 0.3);
    
    osc.connect(g).connect(audioCtx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.35);
  }
}

// ------------------------------
// Geometry helpers
// ------------------------------

function segmentIntersectsAabb(ax, ay, bx, by, rx, ry, rw, rh) {
  // Liang-Barsky clipping (fast line vs AABB)
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;

  const p = [-dx, dx, -dy, dy];
  const q = [ax - rx, rx + rw - ax, ay - ry, ry + rh - ay];

  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return true;
}

// ------------------------------
// Entities
// ------------------------------

class WordTile {
  constructor({ x, y, vx, vy, word, gender }) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.word = word;
    this.gender = gender;

    this.w = 150;
    this.h = 56;

    this.hit = false;
    this.hitOk = false;
    this.spawnedAt = nowMs();
  }

  aabb() {
    return { x: this.x - this.w / 2, y: this.y - this.h / 2, w: this.w, h: this.h };
  }

  update(dt, gravity) {
    this.vy += gravity * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
  }

  draw(ctx, missionGender) {
    const { x, y, w, h } = this.aabb();
    const isTarget = this.gender === missionGender;
    const stroke = 'rgba(231,238,252,.26)';
    const shadow = 'rgba(231,238,252,.22)';

    ctx.save();

    // board (image if available, else glassy rect)
    // Do not use color-coding (no red/blue split): keep a single neutral style.
    ctx.shadowColor = shadow;
    ctx.shadowBlur = 16;

    if (assets.tile) {
      drawImageCover(ctx, assets.tile, x, y, w, h);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      roundRect(ctx, x, y, w, h, 14);
      ctx.stroke();
    } else {
      const grd = ctx.createLinearGradient(x, y, x, y + h);
      grd.addColorStop(0, `rgba(231,238,252,.18)`);
      grd.addColorStop(1, `rgba(231,238,252,.08)`);
      ctx.fillStyle = grd;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;

      roundRect(ctx, x, y, w, h, 14);
      ctx.fill();
      ctx.stroke();
    }

    // text
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(231,238,252,.95)';
    ctx.font = '800 22px ui-sans-serif, system-ui, -apple-system, Segoe UI';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.word, this.x, this.y - 2);

    ctx.restore();
  }
}

class Fragment {
  constructor({ x, y, vx, vy, w, h, side, word, color }) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.w = w;
    this.h = h;
    this.side = side; // 'L' | 'R'
    this.word = word;
    this.color = color;
    this.life = 0.75;
  }

  update(dt, gravity) {
    this.vy += gravity * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
  }

  draw(ctx) {
    const alpha = clamp(this.life / 0.75, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(103,213,255,.25)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = this.color;
    ctx.strokeStyle = 'rgba(231,238,252,.22)';
    ctx.lineWidth = 1;

    const x = this.x - this.w / 2;
    const y = this.y - this.h / 2;
    roundRect(ctx, x, y, this.w, this.h, 12);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(231,238,252,.9)';
    ctx.font = '800 18px ui-sans-serif, system-ui, -apple-system, Segoe UI';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const clipX = this.side === 'L' ? x : x + this.w / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, y, this.w / 2, this.h);
    ctx.clip();
    ctx.fillText(this.word, this.x, this.y);
    ctx.restore();

    ctx.restore();
  }
}

class Particle {
  constructor({ x, y, vx, vy, r, color, life }) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.r = r;
    this.color = color;
    this.life = life;
    this.maxLife = life;
  }

  update(dt, gravity) {
    this.vy += gravity * 0.25 * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
  }

  draw(ctx) {
    const a = clamp(this.life / this.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

class PraiseText {
  constructor({ x, y, text, color, shadowColor, fontSize, weight }) {
    this.x = x;
    this.y = y;
    this.vx = rand(-40, 40);
    this.vy = -rand(110, 170);
    this.text = text;
    this.color = color;
    this.shadowColor = shadowColor;
    this.fontSize = fontSize;
    this.weight = weight;
    this.life = 0.75;
    this.maxLife = 0.75;
    this.rot = rand(-0.08, 0.08);
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vx *= Math.pow(0.001, dt);
    this.vy *= Math.pow(0.04, dt);
    this.life -= dt;
  }

  draw(ctx) {
    const a = clamp(this.life / this.maxLife, 0, 1);
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    ctx.globalAlpha = a;
    ctx.shadowColor = this.shadowColor ?? 'rgba(103,213,255,.55)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = this.color;
    const weight = this.weight ?? 900;
    const fontSize = this.fontSize ?? 24;
    ctx.font = `${weight} ${fontSize}px ui-sans-serif, system-ui, -apple-system, Segoe UI`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.text, 0, 0);
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// ------------------------------
// Game State
// ------------------------------

const game = {
  running: true,
  score: 0,
  startedAt: nowMs(),
  graceCountdownLast: null,
  maxLives: 4,
  lives: 4,

  missionGender: 'F',
  missionChangedAt: nowMs(),
  missionIntervalSec: 20,

  spawnTimer: 0,
  spawnIntervalSec: 0.75,

  gravity: 980, // px/s^2

  tiles: [],
  fragments: [],
  particles: [],
  praises: [],

  // swipe
  pointerDown: false,
  swipePoints: [], // {x,y,t}
  swipeStrokeSlicedOkCount: 0,
  lastSwipeSliceAt: 0,
  combo: 1,

  // feedback
  flashRed: 0,
};

const praisePhrases = [
  '好嘢！🔥',
  '靚斬！✨',
  '正呀！💥',
  '勁！⚡',
  '冇得輸！🏆',
  '穩陣！✅',
  '好準！🎯',
  '反應超快！⚡',
  '你係真忍者！🥷',
  '呢刀好狠！🗡️',
  '無懈可擊！🛡️',
  'Keep 住！🚀',
  '繼續嚟！💪',
  '節奏啱晒！🎵',
  '語感上晒線！🧠',
  '讀得好清楚！🗣️',
  '爆分啦！📈',
  '唔錯喎！😎',
  '完美！🌟',
  '神反射！👑',
];

const scoldPhrases = [
  '喂！唔啱呀！🙅',
  '搞乜呀？睇清楚先！👀',
  '咪亂斬喎！🛑',
  '任務係咩？望一望！🎯',
  '呢個唔係目標。🚫',
  '收手！唔好衝動！✋',
  '太急啦！慢半秒！⏱️',
  '你係靠估㗎？🎲',
  '醒啲！再專心！🧠',
  '陰陽都搞錯？😤',
  '唔好亂嚟。😑',
  '錯咗！重嚟！🔁',
  '停！呢個唔切！❌',
  '唔係呢個呀！🙅‍♀️',
  '睇字先斬！🔎',
  'Focus 啲啦！🎧',
  '唔得喎…🥲',
  '差好遠呀！📉',
  '仲想唔想攞分？😈',
  '忍住！放過佢！🧘',
];

function pickPraise() {
  return praisePhrases[(Math.random() * praisePhrases.length) | 0];
}

function pickScold() {
  return scoldPhrases[(Math.random() * scoldPhrases.length) | 0];
}

function genderLabel(g) {
  return g === 'F' ? '陰性(F)' : '陽性(M)';
}

function pushCallout(text, {
  x = window.innerWidth / 2,
  y = window.innerHeight * 0.22,
  fontSize = 26,
  life = 0.9,
} = {}) {
  const p = new PraiseText({
    x,
    y,
    text,
    color: 'rgba(231,238,252,.98)',
    shadowColor: 'rgba(231,238,252,.55)',
    fontSize,
    weight: 950,
  });
  p.life = life;
  p.maxLife = life;
  game.praises.push(p);
}

function resetGame() {
  game.running = true;
  game.score = 0;
  game.startedAt = nowMs();
  game.graceCountdownLast = null;
  game.lives = game.maxLives;
  game.missionGender = 'F';
  game.missionChangedAt = nowMs();
  game.spawnTimer = 0;
  game.spawnIntervalSec = 0.75;
  game.gravity = 900;
  game.tiles.length = 0;
  game.fragments.length = 0;
  game.particles.length = 0;
  game.praises.length = 0;
  game.pointerDown = false;
  game.swipePoints.length = 0;
  game.swipeStrokeSlicedOkCount = 0;
  game.lastSwipeSliceAt = 0;
  game.combo = 1;
  game.flashRed = 0;

  overlay.classList.add('hidden');
  updateUi();
}

function updateUi() {
  const elapsed = elapsedSinceStartSec();
  const grace = elapsed < GRACE_SEC;
  const remaining = Math.max(0, GRACE_SEC - elapsed);
  const countdown = Math.ceil(remaining);
  const missionText = game.missionGender === 'F'
    ? '🎯 今鋪任務：斬晒啲陰性名詞！'
    : '🎯 今鋪任務：斬晒啲陽性名詞！';
  if (grace) {
    uiMission.textContent = (countdown <= 3)
      ? `${missionText}  🛡️保護：${countdown}…`
      : `${missionText}  🛡️新手保護中`;
  } else {
    uiMission.textContent = missionText;
  }
  uiScore.textContent = `🏆 分數：${game.score}`;
  uiLives.textContent = '❤'.repeat(game.lives) + '🖤'.repeat(Math.max(0, game.maxLives - game.lives));
  uiCombo.textContent = `⚡ 連擊：x${game.combo}`;
}

function gameOver() {
  game.running = false;
  finalScore.textContent = `🏁 你攞咗 ${game.score} 分`;
  overlay.classList.remove('hidden');
}

restartBtn.addEventListener('click', () => resetGame());

// ------------------------------
// Tips (general heuristics; no direct answers)
// ------------------------------

const tips = [
  '💡 字尾係 -tion / -sion（ex: nation, décision）多數係陰性。',
  '💡 字尾係 -té / -tée / -ture（ex: liberté, culture）多數係陰性。',
  '💡 字尾係 -ette / -ie / -ence / -ance（ex: baguette, science）通常偏陰性。',
  '⚠️ 字尾係 -age / -ment（ex: fromage, moment）通常偏陽性，但例外唔少。',
  '💡 字尾係 -eau / -isme / -oir（ex: bateau, tourisme）多數偏陽性。',
  '💡 字尾係 -ique / -ique（ex: musique, logique）好多係陰性（但都有例外）。',
  '💡 字尾係 -ade / -ude / -esse（ex: salade, attitude, jeunesse）通常偏陰性。',
  '💡 字尾係 -eur 多數偏陽性，但如果係「感覺/狀態」好多其實係陰性（ex: peur, chaleur）。',
  '⚠️ 見到字尾 -e 唔好即刻當陰性：好多陽性都會有 -e（ex: problème, système）。',
  '💡 星期、月份、季節通常偏陽性（ex: lundi, janvier, printemps）。',
  '💡 語言名、顏色名（當名詞用）好多偏陽性（ex: le français, le rouge）。',
  '💡 大多數國名：-e 結尾好多係陰性；唔係 -e 結尾好多係陽性（例外一堆，當參考就好）。',
  '🧠 有啲字真係要背：你每次錯就記低，之後「只練錯嗰堆」會快好多。',
  '🎧 用耳記：試下將個名詞放入一句短句讀出嚟，會更易記到陰/陽。',
  '⏱️ 反射練習：見到唔肯定就先放生，等下一個；命比一分更值錢。',
  '🧑‍🏫 人／職業名詞通常跟性別，但而家好多都有陰/陽兩式（ex: acteur/actrice）。',
  '📚 唔好淨係靠規律：見得多 + 讀得多，反射先會快。',
  '📝 如果你成日錯同一批字，可以自己開個「易錯清單」重複練。',
  '🧘 見到不確定就先唔好斬：留命緊要過貪分。',
  '🗣️ 目標係反射：試下大聲讀出個字，腦會記得快啲。',
];

function openTips() {
  if (!tipsOverlay) return;
  if (overlay && !overlay.classList.contains('hidden')) return; // don't stack modals

  if (tipsList) {
    tipsList.innerHTML = '';
    for (const t of tips) {
      const li = document.createElement('li');
      li.textContent = t;
      tipsList.appendChild(li);
    }
  }
  tipsOverlay.classList.remove('hidden');
}

function closeTips() {
  if (!tipsOverlay) return;
  tipsOverlay.classList.add('hidden');
}

if (tipsBtn) {
  tipsBtn.addEventListener('click', () => openTips());
}
if (tipsClose) {
  tipsClose.addEventListener('click', () => closeTips());
}
if (tipsOverlay) {
  tipsOverlay.addEventListener('click', (e) => {
    if (e.target === tipsOverlay) closeTips();
  });
}

window.addEventListener('keydown', (e) => {
  if (e.key === '?' || e.key === 'h' || e.key === 'H') {
    if (!tipsOverlay) return;
    if (tipsOverlay.classList.contains('hidden')) openTips();
    else closeTips();
  }
  if (e.key === 'Escape') {
    if (tipsOverlay && !tipsOverlay.classList.contains('hidden')) closeTips();
  }
});

// ------------------------------
// Input
// ------------------------------

function getCanvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  };
}

function pushSwipePoint(p) {
  const t = nowMs();
  game.swipePoints.push({ x: p.x, y: p.y, t });

  // keep last ~140ms points
  const cutoff = t - 140;
  while (game.swipePoints.length > 0 && game.swipePoints[0].t < cutoff) {
    game.swipePoints.shift();
  }
}

canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  const p = getCanvasPos(e);
  canvas.setPointerCapture(e.pointerId);
  game.pointerDown = true;
  game.swipePoints.length = 0;
  game.swipeStrokeSlicedOkCount = 0;
  pushSwipePoint(p);
}, { passive: true });

let lastSwipeSoundTime = 0;
function playSwipeSound() {
  if (!audioCtx) return;
  const now = nowMs();
  if (now - lastSwipeSoundTime < 200) return; // Prevent spamming swishes
  lastSwipeSoundTime = now;
  
  const t0 = audioCtx.currentTime;
  
  // White noise burst with a fast envelope for the 'shhh' blade swish
  const bufferSize = audioCtx.sampleRate * 0.15; // 0.15s duration
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  
  const noise = audioCtx.createBufferSource();
  noise.buffer = buffer;
  
  // Bandpass filter to make it sound like wind or swiping blade
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(800 + Math.random() * 600, t0); // Pitch variation
  filter.frequency.exponentialRampToValueAtTime(3000, t0 + 0.1);
  filter.Q.value = 1.0;
  
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(0.08, t0 + 0.03); // Subtle background swish
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.15);
  
  noise.connect(filter).connect(gain).connect(audioCtx.destination);
  noise.start(t0);
  noise.stop(t0 + 0.15);
}

canvas.addEventListener('pointermove', (e) => {
  if (!game.pointerDown || !game.running) return;
  const p = getCanvasPos(e);
  
  // Calculate dist to optionally trigger sounds for fast swipes
  if (game.swipePoints.length > 0) {
      const last = game.swipePoints[game.swipePoints.length - 1];
      const dx = p.x - last.x;
      const dy = p.y - last.y;
      if (dx*dx + dy*dy > 30*30) {
          playSwipeSound();
      }
  }

  pushSwipePoint(p);
  checkSwipeCollisions();
}, { passive: true });

function endStroke() {
  if (!game.pointerDown) return;
  game.pointerDown = false;

  // Combo update: 2+ correct slices in one stroke => combo up, else decay
  if (game.swipeStrokeSlicedOkCount >= 2) {
    game.combo = clamp(game.combo + 1, 1, 9);
  } else {
    // gentle decay if idle for a moment
    const dtSinceSlice = (nowMs() - game.lastSwipeSliceAt) / 1000;
    if (dtSinceSlice > 0.8) game.combo = clamp(game.combo - 1, 1, 9);
  }

  updateUi();
}

canvas.addEventListener('pointerup', endStroke, { passive: true });
canvas.addEventListener('pointercancel', endStroke, { passive: true });
canvas.addEventListener('pointerleave', endStroke, { passive: true });

// ------------------------------
// Spawning + difficulty
// ------------------------------

function currentDifficultyFactor() {
  // gentler ramp based on score (overall easier)
  const t = game.score / 450; // every 450 points increase
  return clamp(1 + t * 0.09, 1, 1.8);
}

function spawnTile() {
  const w = window.innerWidth;
  const h = window.innerHeight;

  const d = currentDifficultyFactor();
  const elapsedSec = elapsedSinceStartSec();
  const ease = clamp(elapsedSec / 45, 0, 1);
  const speedScale = 0.82 + 0.18 * ease;
  const startX = rand(w * 0.1, w * 0.9);
  const startY = h + 60;

  const vx = rand(-120, 120) * d * speedScale;
  // Pop higher (higher arc) without speeding up spawn rate.
  const vy = -rand(940, 1240) * d * speedScale;

  const { word, gender } = pickWord({ score: game.score, elapsedSec });
  game.tiles.push(new WordTile({ x: startX, y: startY, vx, vy, word, gender }));
}

// ------------------------------
// Collision
// ------------------------------

function checkSwipeCollisions() {
  if (game.swipePoints.length < 2) return;
  const a = game.swipePoints[game.swipePoints.length - 2];
  const b = game.swipePoints[game.swipePoints.length - 1];

  // thin out micro-moves
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx * dx + dy * dy < 18 * 18) return;

  for (const tile of game.tiles) {
    if (tile.hit) continue;
    const box = tile.aabb();
    const hit = segmentIntersectsAabb(a.x, a.y, b.x, b.y, box.x, box.y, box.w, box.h);
    if (!hit) continue;

    const ok = tile.gender === game.missionGender;
    tile.hit = true;
    tile.hitOk = ok;

    if (ok) {
      game.lastSwipeSliceAt = nowMs();
      game.swipeStrokeSlicedOkCount++;
      const base = 10;
      const bonus = (game.swipeStrokeSlicedOkCount >= 2) ? 6 : 0;
      game.score += Math.round((base + bonus) * game.combo);
      playHit({ ok: true });
      spawnJuice(tile, { ok: true });
      pushCallout(`✅ 正確！${genderLabel(game.missionGender)}`, {
        x: tile.x,
        y: tile.y - 56,
        fontSize: 22,
        life: 0.65,
      });
    } else {
      playHit({ ok: false });
      spawnJuice(tile, { ok: false });
      pushCallout(`❌ 錯！要斬 ${genderLabel(game.missionGender)}`, {
        x: tile.x,
        y: tile.y - 56,
        fontSize: 24,
        life: 0.9,
      });
      loseLife('wrong');
    }

    updateUi();
  }
}

function loseLife(reason) {
  if (!game.running) return;

  // Newbie grace: first 20 seconds no life loss
  if (elapsedSinceStartSec() < GRACE_SEC) {
    game.flashRed = 0.09;
    updateUi();
    return;
  }

  game.lives -= 1;
  // no red/blue feedback: use a neutral flash
  game.flashRed = 0.14;
  if (game.lives <= 0) {
    game.lives = 0;
    updateUi();
    gameOver();
    return;
  }
  updateUi();
}

function spawnJuice(tile, { ok }) {
  // split into two halves + particles
  const box = tile.aabb();
  const tileColor = 'rgba(231,238,252,.14)';

  const fragV = ok ? 240 : 180;
  game.fragments.push(new Fragment({
    x: tile.x - 22,
    y: tile.y,
    vx: -fragV,
    vy: tile.vy * 0.2 - 80,
    w: box.w,
    h: box.h,
    side: 'L',
    word: tile.word,
    color: tileColor,
  }));
  game.fragments.push(new Fragment({
    x: tile.x + 22,
    y: tile.y,
    vx: fragV,
    vy: tile.vy * 0.2 - 80,
    w: box.w,
    h: box.h,
    side: 'R',
    word: tile.word,
    color: tileColor,
  }));

  const count = ok ? 28 : 18;
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2);
    const sp = rand(ok ? 120 : 80, ok ? 420 : 260);
    game.particles.push(new Particle({
      x: tile.x,
      y: tile.y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - rand(40, 200),
      r: rand(1.2, ok ? 3.4 : 2.8),
      color: 'rgba(231,238,252,.9)',
      life: rand(0.25, ok ? 0.55 : 0.45),
    }));
  }

  if (ok) {
    const phrase = pickPraise();
    game.praises.push(new PraiseText({
      x: tile.x,
      y: tile.y - 18,
      text: phrase,
      color: 'rgba(231,238,252,.95)',
      shadowColor: 'rgba(231,238,252,.45)',
      fontSize: 24,
      weight: 900,
    }));
  } else {
    const phrase = pickScold();
    game.praises.push(new PraiseText({
      x: tile.x,
      y: tile.y - 18,
      text: phrase,
      color: 'rgba(231,238,252,.9)',
      shadowColor: 'rgba(231,238,252,.3)',
      fontSize: 22,
      weight: 900,
    }));
  }
}

// ------------------------------
// Rendering
// ------------------------------

function drawBackground() {
  const w = window.innerWidth;
  const h = window.innerHeight;

  ctx.save();

  if (assets.bg) {
    drawImageCover(ctx, assets.bg, 0, 0, w, h);
    // darken for readability
    ctx.fillStyle = 'rgba(5, 10, 18, 0.34)';
    ctx.fillRect(0, 0, w, h);
  } else {
    // chalkboard-ish fallback
    const grd = ctx.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, 'rgba(15,24,44,1)');
    grd.addColorStop(1, 'rgba(7,12,24,1)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
  }

  // subtle vignette
  const rad = ctx.createRadialGradient(w * 0.5, h * 0.35, 60, w * 0.5, h * 0.35, Math.max(w, h) * 0.8);
  rad.addColorStop(0, 'rgba(255,255,255,.04)');
  rad.addColorStop(1, 'rgba(0,0,0,.58)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // Eiffel silhouette (simple) only when not using a background image
  if (!assets.bg) {
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = 'rgba(231,238,252,.35)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';

    const baseY = h * 0.88;
    const cx = w * 0.82;
    const towerH = h * 0.55;

    ctx.beginPath();
    ctx.moveTo(cx, baseY - towerH);
    ctx.lineTo(cx, baseY - towerH * 0.84);
    ctx.stroke();

    ctx.lineWidth = 4;
    ctx.beginPath();
    // legs
    ctx.moveTo(cx, baseY - towerH * 0.15);
    ctx.lineTo(cx - towerH * 0.15, baseY);
    ctx.moveTo(cx, baseY - towerH * 0.15);
    ctx.lineTo(cx + towerH * 0.15, baseY);
    // cross braces
    ctx.moveTo(cx - towerH * 0.09, baseY - towerH * 0.25);
    ctx.lineTo(cx + towerH * 0.09, baseY - towerH * 0.25);
    ctx.moveTo(cx - towerH * 0.065, baseY - towerH * 0.36);
    ctx.lineTo(cx + towerH * 0.065, baseY - towerH * 0.36);
    ctx.stroke();

    // base line
    ctx.globalAlpha = 0.1;
    ctx.strokeStyle = 'rgba(231,238,252,.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    ctx.lineTo(w, baseY);
    ctx.stroke();
  }

  // Subtle cartoon character in the background (original mascot).
  // If you add your own file: img/mascot.* or img/character.* it will override.
  {
    const margin = 18;
    const targetH = Math.min(320, Math.max(200, h * 0.42));

    const drawMascotImage = (img) => {
      const iw = img.naturalWidth || img.width || 1;
      const ih = img.naturalHeight || img.height || 1;
      const ar = iw / ih;
      const mw = targetH * ar;
      const mx = (w - mw) / 2; // Center horizontally
      const my = (h - targetH) / 2; // Center vertically
      ctx.save();
      ctx.globalAlpha = 0.5; // Increased opacity
      ctx.drawImage(img, mx, my, mw, targetH);
      ctx.restore();
    };

    if (assets.mascot) {
      drawMascotImage(assets.mascot);
    } else {
      // Procedural fallback: simple chibi silhouette
      const size = Math.min(300, Math.max(200, h * 0.38));
      const x = (w - size * 0.55) / 2;
      const y = (h - size) / 2;

      ctx.save();
      ctx.globalAlpha = 0.5; // Increased opacity
      ctx.translate(x, y);

      // head
      ctx.fillStyle = 'rgba(10,14,24,1)';
      ctx.beginPath();
      ctx.arc(size * 0.28, size * 0.32, size * 0.20, 0, Math.PI * 2);
      ctx.fill();

      // body
      ctx.beginPath();
      roundRect(ctx, size * 0.14, size * 0.50, size * 0.28, size * 0.38, size * 0.10);
      ctx.fill();

      // bandana
      ctx.fillStyle = 'rgba(255,42,77,1)';
      ctx.beginPath();
      roundRect(ctx, size * 0.10, size * 0.26, size * 0.36, size * 0.10, size * 0.06);
      ctx.fill();

      ctx.restore();
    }
  }

  ctx.restore();
}

function drawImageCover(ctx, img, x, y, w, h) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  const scale = Math.max(w / iw, h / ih);
  const sw = Math.round(w / scale);
  const sh = Math.round(h / scale);
  const sx = Math.round((iw - sw) / 2);
  const sy = Math.round((ih - sh) / 2);
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawSwipeTrail() {
  const pts = game.swipePoints;
  if (pts.length < 2) return;

  const t = nowMs();

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // glow underlay
  ctx.globalCompositeOperation = 'lighter';
  ctx.shadowBlur = 18;
  ctx.shadowColor = 'rgba(231,238,252,.55)';

  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const age = clamp((t - p.t) / 140, 0, 1);
    const w = 10 - 7 * age;

    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);

    // variable width by redrawing segments (simple)
    ctx.lineWidth = w;
  }

  ctx.strokeStyle = 'rgba(231,238,252,.55)';
  ctx.stroke();

  // crisp core line
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(231,238,252,.8)';
  ctx.stroke();

  ctx.restore();
}

function drawFlash() {
  if (game.flashRed <= 0) return;
  ctx.save();
  ctx.globalAlpha = clamp(game.flashRed / 0.18, 0, 1) * 0.35;
  ctx.fillStyle = 'rgba(231,238,252,1)';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.restore();
}

// ------------------------------
// Main Loop
// ------------------------------

let last = nowMs();

function tick() {
  const t = nowMs();
  const dt = Math.min(0.033, (t - last) / 1000);
  last = t;

  step(dt);
  render();

  requestAnimationFrame(tick);
}

function step(dt) {
  const elapsedSec = elapsedSinceStartSec();

  // Grace countdown prompt (last 3 seconds)
  if (elapsedSec < GRACE_SEC) {
    const remaining = GRACE_SEC - elapsedSec;
    const n = Math.ceil(remaining);
    if (n <= 3 && n >= 1 && n !== game.graceCountdownLast) {
      game.graceCountdownLast = n;
      game.praises.push(new PraiseText({
        x: window.innerWidth / 2,
        y: window.innerHeight * 0.26,
        text: `🛡️ 保護 ${n}…`,
        color: 'rgba(231,238,252,.98)',
        shadowColor: 'rgba(231,238,252,.55)',
        fontSize: 44,
        weight: 900,
      }));
    }
  }

  // gentle gravity ramp (early easier)
  const gravEase = clamp(elapsedSec / 60, 0, 1);
  game.gravity = 900 + 60 * gravEase;

  // mission switching
  if (game.running) {
    const sec = (nowMs() - game.missionChangedAt) / 1000;
    const interval = elapsedSec < 50 ? 26 : game.missionIntervalSec;
    if (elapsedSec >= 18 && sec >= interval) {
      game.missionGender = game.missionGender === 'F' ? 'M' : 'F';
      game.missionChangedAt = nowMs();
      updateUi();
    }
  }

  // spawn
  if (game.running) {
    game.spawnTimer += dt;
    const d = currentDifficultyFactor();
    // Start slower, then ramp to normal pace.
    const spawnEase = clamp(elapsedSec / 60, 0, 1);
    const baseInterval = 1.05 - 0.30 * spawnEase; // 1.05s -> 0.75s
    game.spawnIntervalSec = clamp(baseInterval / d, 0.34, baseInterval);

    while (game.spawnTimer >= game.spawnIntervalSec) {
      game.spawnTimer -= game.spawnIntervalSec;
      spawnTile();
    }
  }

  // update tiles
  const h = window.innerHeight;

  for (const tile of game.tiles) {
    if (!tile.hit) tile.update(dt, game.gravity);
  }

  // off-screen handling
  for (const tile of game.tiles) {
    if (tile.hit) continue;
    if (tile.y - tile.h / 2 > h + 30) {
      // missed
      const missedTarget = tile.gender === game.missionGender;
      tile.hit = true;
      tile.hitOk = false;
      if (missedTarget) {
        pushCallout(`⏬ 漏咗！要斬 ${genderLabel(game.missionGender)}`, {
          x: window.innerWidth / 2,
          y: window.innerHeight * 0.20,
          fontSize: 26,
          life: 0.95,
        });
        loseLife('miss');
      }
    }
  }

  // cleanup tiles
  game.tiles = game.tiles.filter(ti => !ti.hit);

  // update fragments / particles
  for (const fr of game.fragments) fr.update(dt, game.gravity);
  game.fragments = game.fragments.filter(fr => fr.life > 0 && fr.y < h + 120);

  for (const p of game.particles) p.update(dt, game.gravity);
  game.particles = game.particles.filter(p => p.life > 0);

  for (const pr of game.praises) pr.update(dt);
  game.praises = game.praises.filter(pr => pr.life > 0);

  // flash decay
  game.flashRed -= dt;

  // swipe point decay if not holding
  if (!game.pointerDown) {
    const cutoff = nowMs() - 120;
    while (game.swipePoints.length > 0 && game.swipePoints[0].t < cutoff) {
      game.swipePoints.shift();
    }
  }
}

function render() {
  drawBackground();

  // entities
  for (const tile of game.tiles) tile.draw(ctx, game.missionGender);
  for (const fr of game.fragments) fr.draw(ctx);
  for (const p of game.particles) p.draw(ctx);
  for (const pr of game.praises) pr.draw(ctx);

  drawSwipeTrail();
  drawFlash();
}

updateUi();
requestAnimationFrame(tick);
