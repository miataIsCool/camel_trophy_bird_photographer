import { BIRD_SPECIES } from './birds.js';

export const STORAGE_KEY = 'camelTrophyBirdAlbum';

export function getBirdAlbum() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveBirdPhoto(speciesId, photoDataUrl, distance) {
  const album = getBirdAlbum();
  const existed = Boolean(album[speciesId]);
  album[speciesId] = {
    speciesId,
    photoDataUrl,
    distance: Math.round(distance * 10) / 10,
    capturedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(album));
  } catch {
    // Ha a tárhely megtelt, ne akadjon el a program
  }
  return { album, existed };
}

export function clearBirdAlbum() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // figyelmen kívül hagyva
  }
}

// Stilizált egyszínű madársziluettek (inline SVG) a még nem fotózott fajokhoz
const SILHOUETTES = {
  jegmadar:
    '<path d="M28 50 C34 34 50 28 63 31 L72 22 C79 20 86 24 88 30 L108 32 L88 37 C84 48 72 56 54 57 L38 66 L41 55 C34 55 29 53 28 50 Z"/>',
  szirti_sas:
    '<path d="M16 32 C34 22 48 25 58 34 L63 29 C67 27 72 29 74 33 L80 35 L73 38 C70 43 65 44 60 44 C50 53 36 59 18 58 L38 44 L22 39 Z M58 34 C66 19 82 14 104 16 L86 30 L98 35 L72 39 Z"/>',
  szurke_gem:
    '<path d="M46 44 C49 36 59 35 64 40 C67 34 62 27 65 21 C68 16 74 16 78 19 L95 21 L79 24 C76 28 71 33 70 41 C72 47 66 53 56 54 L46 57 L48 51 L41 52 Z M55 53 L55 72 M61 53 L61 72" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
  erdei_fulesbagoly:
    '<path d="M47 22 L44 13 L53 19 C57 18 63 18 67 19 L76 13 L73 22 C77 27 78 33 74 37 C79 44 78 57 70 63 L64 68 L60 64 L56 68 L50 63 C42 57 41 44 46 37 C42 33 43 27 47 22 Z"/>',
  nagy_fakopancs:
    '<path d="M48 64 L48 16 M48 56 C55 56 60 47 59 38 C63 35 66 30 65 25 C64 21 59 20 56 22 L48 22 L53 26 C49 32 49 44 51 54 L47 65 Z" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  vorosbegy:
    '<path d="M36 53 C40 40 50 32 62 34 C66 27 74 26 79 30 L88 33 L80 36 C79 46 70 54 57 55 L42 62 L46 53 Z M56 55 L56 66 M63 55 L63 66" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
};

function silhouetteSvg(speciesId) {
  const body = SILHOUETTES[speciesId] || SILHOUETTES.vorosbegy;
  return `<svg class="bird-silhouette" viewBox="0 0 120 80" aria-hidden="true">${body}</svg>`;
}

export function createAlbum({ vehicle, followCam, photoMode }) {
  const albumEl = document.getElementById('bird-album');
  const gridEl = document.getElementById('album-grid');
  const progressEl = document.getElementById('album-progress');
  const completeBannerEl = document.getElementById('album-complete');
  const closeBtn = document.getElementById('album-close');
  const clearBtn = document.getElementById('album-clear');
  const tallyBtn = document.getElementById('bird-tally-btn');
  const birdCountEl = document.getElementById('bird-count');

  const lightboxEl = document.getElementById('album-lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxTitle = document.getElementById('lightbox-title');
  const lightboxMeta = document.getElementById('lightbox-meta');
  const lightboxFact = document.getElementById('lightbox-fact');
  const lightboxCloseBtn = document.getElementById('lightbox-close');

  let isOpen = false;
  let wasPhotoActive = false;

  function render() {
    const album = getBirdAlbum();
    const total = BIRD_SPECIES.length;
    const foundCount = BIRD_SPECIES.filter((s) => Boolean(album[s.id])).length;

    if (birdCountEl) birdCountEl.textContent = String(foundCount);
    if (progressEl) progressEl.textContent = `Megfigyelt fajok: ${foundCount} / ${total}`;
    if (completeBannerEl) completeBannerEl.hidden = foundCount < total;

    gridEl.innerHTML = '';
    for (let i = 0; i < BIRD_SPECIES.length; i++) {
      const species = BIRD_SPECIES[i];
      const entry = album[species.id];
      const card = document.createElement('article');
      card.className = `journal-card ${entry ? 'captured' : 'unknown'}`;
      card.dataset.speciesId = species.id;

      if (entry) {
        const tilt = i % 2 === 0 ? '-1.4deg' : '1.3deg';
        card.innerHTML = `
          <span class="stamp-badge">DOKUMENTÁLVA</span>
          <button type="button" class="photo-frame" style="--tilt: ${tilt}" title="Nagyítás">
            <span class="corner-tape tl"></span>
            <span class="corner-tape br"></span>
            <img src="${entry.photoDataUrl}" alt="${species.name}">
          </button>
          <h3 class="card-title">${species.name}</h3>
          <div class="card-meta">Távolság: ${Math.round(entry.distance)} m</div>
          <p class="card-note">${species.funFact}</p>
        `;
        card.querySelector('.photo-frame').addEventListener('click', () => {
          openLightbox(species, entry);
        });
      } else {
        card.innerHTML = `
          <div class="photo-frame missing">
            <span class="corner-tape tl"></span>
            <span class="corner-tape br"></span>
            ${silhouetteSvg(species.id)}
            <span class="unknown-label">Ismeretlen faj</span>
          </div>
          <h3 class="card-title">Ismeretlen faj</h3>
          <p class="card-note">${species.habitatHint}</p>
        `;
      }
      gridEl.appendChild(card);
    }
  }

  function openLightbox(species, entry) {
    lightboxImg.src = entry.photoDataUrl;
    lightboxImg.alt = species.name;
    lightboxTitle.textContent = species.name;
    lightboxMeta.textContent = `Távolság: ${Math.round(entry.distance)} m`;
    lightboxFact.textContent = species.funFact;
    lightboxEl.hidden = false;
  }

  function closeLightbox() {
    lightboxEl.hidden = true;
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    wasPhotoActive = Boolean(photoMode && photoMode.active);
    if (photoMode && photoMode.setPaused) photoMode.setPaused(true);
    if (vehicle) vehicle.setControlsEnabled(false);
    if (followCam) followCam.enabled = false;
    render();
    albumEl.hidden = false;
  }

  function close() {
    if (!isOpen) return;
    closeLightbox();
    isOpen = false;
    albumEl.hidden = true;

    if (photoMode && photoMode.setPaused) photoMode.setPaused(false);
    if (!wasPhotoActive && (!photoMode || !photoMode.active)) {
      if (vehicle) vehicle.setControlsEnabled(true);
      if (followCam) followCam.enabled = true;
    }
  }

  function toggle() {
    if (isOpen) close();
    else open();
  }

  // Eseménykezelők
  if (tallyBtn) {
    tallyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggle();
    });
  }
  closeBtn.addEventListener('click', close);
  clearBtn.addEventListener('click', () => {
    if (!window.confirm('Biztosan törölni szeretnéd a teljes madárnaplót? Minden eddigi fotó elvész.')) return;
    clearBirdAlbum();
    closeLightbox();
    render();
  });

  albumEl.addEventListener('click', (e) => {
    if (e.target === albumEl) close();
  });
  lightboxCloseBtn.addEventListener('click', closeLightbox);
  lightboxEl.addEventListener('click', (e) => {
    if (e.target === lightboxEl) closeLightbox();
  });

  // Capture fázisban figyeljük a Tab, B és Esc gombokat, hogy megelőzzük a fotózás/jármű kezelőit
  window.addEventListener('keydown', (e) => {
    if ((e.code === 'Tab' || e.code === 'KeyB') && !e.repeat) {
      e.preventDefault();
      e.stopImmediatePropagation();
      toggle();
      return;
    }
    if (isOpen && e.code === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!lightboxEl.hidden) closeLightbox();
      else close();
    }
  }, true);

  render();

  return {
    get isOpen() { return isOpen; },
    open,
    close,
    toggle,
    refresh: render,
  };
}
