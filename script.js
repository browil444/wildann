/* ═══════════════════════════════════════════════════════════════
   ROMANTIC WEBSITE - SCRIPT UTAMA
   Dibuat oleh: Wildan
   Deskripsi: Mengelola semua fungsi website romantis,
              termasuk Firebase, galeri foto, musik, video,
              panel admin, animasi, dan interaksi pengguna.
 ═══════════════════════════════════════════════════════════════ */

/* ---------------------------------------------------------------
   1. DATA DEFAULT WEBSITE
   Semua konten bawaan yang dipakai jika Firebase belum ada data.
--------------------------------------------------------------- */
const defaultData = {
  _v: 5,
  password: "2026",
  anniversary_date: "2024-01-01",
  nickname: "",
  hero_subtitle: "",
  about_text: "",
  about_special_list: [],
  surat_body: "",
  quote_text: "",
  card_greeting: "",
  card_desc: "",
  gallery_photos: [],
  playlist: [],
  videos: [
    { title: "Untuk Kamu", ytId: "qQDaxjLReck", caption: "Momen spesial kita bersama 💕" }
  ]
};

/* ---------------------------------------------------------------
   2. VARIABEL GLOBAL
--------------------------------------------------------------- */
let siteData = {};   // data aktif yang digunakan halaman
let _fbReady = false; // status apakah Firebase sudah siap

/* ---------------------------------------------------------------
   3. FIREBASE – INISIALISASI & DATA
--------------------------------------------------------------- */

/**
 * Menunggu Firebase selesai inisialisasi sebelum melanjutkan.
 * Akan timeout setelah 8 detik jika Firebase tidak merespons.
 * @returns {Promise<void>}
 */
function waitForFirebase() {
  return new Promise((resolve) => {
    if (window.__fbReady) { resolve(); return; }
    window.addEventListener('firebase-ready', () => resolve(), { once: true });
    setTimeout(() => resolve(), 8000); // timeout fallback 8 detik
  });
}

/**
 * Memuat data website dari Firebase Firestore.
 * Jika Firebase gagal, fallback ke localStorage.
 * Jika localStorage juga kosong, gunakan defaultData.
 * @returns {Promise<void>}
 */
async function loadSiteData() {
  await waitForFirebase();

  // Coba baca dari Firebase Firestore
  if (window.__fb) {
    try {
      const { db, doc, getDoc } = window.__fb;
      const docRef = doc(db, "site", "config");
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        const stored = docSnap.data();
        siteData = { ...defaultData };
        // Gabungkan data Firebase ke siteData
        for (let key in stored) {
          siteData[key] = stored[key];
        }
        // Jika versi data lama, reset playlist ke default & simpan ulang
        if (!siteData._v || siteData._v < defaultData._v) {
          siteData.playlist = JSON.parse(JSON.stringify(defaultData.playlist));
          siteData._v = defaultData._v;
          await saveSiteData();
        }
      } else {
        // Belum ada data di Firestore, buat baru dari default
        siteData = JSON.parse(JSON.stringify(defaultData));
        await saveSiteData();
      }
      console.log("✅ Data berhasil dimuat dari Firebase Firestore");
      return;
    } catch (err) {
      console.warn("⚠️ Firebase load gagal, fallback ke localStorage:", err);
    }
  }

  // Fallback: baca dari localStorage
  const stored = localStorage.getItem('wiwil_romantic_site_data');
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      // Migrasi data lama jika versi kurang dari versi default
      if (!parsed._v || parsed._v < defaultData._v) {
        parsed.playlist = JSON.parse(JSON.stringify(defaultData.playlist));
        parsed._v = defaultData._v;
        localStorage.setItem('wiwil_romantic_site_data', JSON.stringify(parsed));
      }
      siteData = parsed;
      // Pastikan semua key default ada
      for (let key in defaultData) {
        if (siteData[key] === undefined) siteData[key] = defaultData[key];
      }
    } catch (e) {
      siteData = JSON.parse(JSON.stringify(defaultData));
    }
  } else {
    // Tidak ada data sama sekali, gunakan default
    siteData = JSON.parse(JSON.stringify(defaultData));
    saveSiteData();
  }
}

/**
 * Menyimpan data website ke Firebase Firestore.
 * Jika Firebase gagal, fallback simpan ke localStorage.
 * Juga menampilkan badge "Tersinkron Firebase" saat berhasil.
 * @returns {Promise<void>}
 */
async function saveSiteData() {
  if (window.__fb) {
    try {
      const { db, doc, setDoc } = window.__fb;
      const docRef = doc(db, "site", "config");
      await setDoc(docRef, siteData);
      // Tampilkan badge sinkronisasi selama 3 detik
      const badge = document.getElementById('fb-sync-badge');
      if (badge) {
        badge.classList.remove('hidden');
        clearTimeout(badge._hideTimer);
        badge._hideTimer = setTimeout(() => badge.classList.add('hidden'), 3000);
      }
      return;
    } catch (err) {
      console.warn("⚠️ Firebase save gagal, fallback ke localStorage:", err);
    }
  }
  // Fallback ke localStorage
  localStorage.setItem('wiwil_romantic_site_data', JSON.stringify(siteData));
}

/**
 * Mengupload file foto ke Firebase Storage.
 * Membuat nama file unik berbasis timestamp untuk menghindari tabrakan.
 * @param {File} file - File gambar yang akan diupload
 * @param {Function} onProgress - Callback dipanggil dengan persentase (0-100)
 * @returns {Promise<string>} URL download foto setelah berhasil diupload
 */
async function uploadPhotoToStorage(file, onProgress) {
  if (!window.__fb) throw new Error("Firebase belum siap. Cek firebase-config.js!");
  const { storage, ref, uploadBytesResumable, getDownloadURL } = window.__fb;
  const timestamp = Date.now();
  // Bersihkan nama file dari karakter yang tidak aman
  const safeFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageRef = ref(storage, `gallery/${timestamp}_${safeFilename}`);

  return new Promise((resolve, reject) => {
    const uploadTask = uploadBytesResumable(storageRef, file);
    uploadTask.on(
      'state_changed',
      (snapshot) => {
        // Hitung dan kirim persentase progress ke callback
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        if (onProgress) onProgress(progress);
      },
      (error) => {
        console.error("Upload error:", error);
        reject(error);
      },
      async () => {
        // Upload selesai, ambil URL download
        const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
        resolve(downloadURL);
      }
    );
  });
}

/* ---------------------------------------------------------------
   4. RENDER DOM – TAMPILKAN DATA KE HALAMAN
--------------------------------------------------------------- */

/**
 * Menerapkan semua data dari siteData ke elemen DOM halaman.
 * Dipanggil setiap kali data berubah (saat load, admin simpan, dll).
 * Mencakup: judul, teks hero, tentang, surat, galeri, playlist, video.
 */
function applyDataToDOM() {
  const nickname = siteData.nickname || "Sayanggkuu";
  document.title = `ForYou`;
  document.getElementById('hero-heading').innerHTML = `${nickname}`;
  document.getElementById('hero-subtitle').textContent = siteData.hero_subtitle;
  document.getElementById('about-paragraph').textContent = siteData.about_text;
  document.getElementById('letter-body').textContent = siteData.surat_body;
  document.getElementById('quote-text').textContent = siteData.quote_text;

  // Update teks kartu amplop
  const cardGreetingEl = document.getElementById('card-greeting');
  if (cardGreetingEl) cardGreetingEl.textContent = siteData.card_greeting || '— Haaiii 😊';

  const cardDescEl = document.getElementById('card-desc');
  if (cardDescEl) {
    const lines = (siteData.card_desc || 'Ada apa nihh\nyukk dibukaa yaa 🤗').split('\n');
    cardDescEl.innerHTML = '<br>' + lines.join('<br> ');
  }

  // Render daftar hal spesial tentang dia
  const listContainer = document.getElementById('about-special-list');
  listContainer.innerHTML = '';
  siteData.about_special_list.forEach((item) => {
    const li = document.createElement('li');
    li.className = 'flex items-start gap-3 text-white/90 scroll-reveal';
    li.innerHTML = `
      <span class="text-[#d4a853] mt-1 shrink-0"><i class="fa-solid fa-heart text-xs"></i></span>
      <span class="font-poppins text-sm leading-relaxed">${item}</span>
    `;
    listContainer.appendChild(li);
  });

  // Set foto profil dari galeri jika ada
  if (siteData.gallery_photos && siteData.gallery_photos.length > 0) {
    document.getElementById('about-photo').src = siteData.gallery_photos[0].url;
  }

  // Render semua section konten
  renderGallery();
  renderPlaylist();
  renderVideos();

  // Update label vinyl dengan lagu pertama di playlist
  if (siteData.playlist && siteData.playlist.length > 0) {
    const first = siteData.playlist[0];
    const vt = document.getElementById('vinyl-title');
    const va = document.getElementById('vinyl-artist');
    if (vt) vt.textContent = first.title;
    if (va) va.textContent = first.artist;
  }

  // Inisialisasi animasi dan fitur visual
  initScrollReveal();
  initHeroStars();
  initHeroHearts();
  startHeroCountdown();
  // Inisialisasi YT Player setelah siteData siap (playlist sudah ada)
  tryInitYTPlayer();
}

/* ---------------------------------------------------------------
   5. AMPLOP – ANIMASI PEMBUKA
--------------------------------------------------------------- */

/** Status apakah amplop sudah dibuka (mencegah double-click) */
let envelopeOpened = false;

/**
 * Membuat partikel emas mengambang di layar amplop.
 * Jumlah partikel dikurangi di mobile untuk performa.
 */
function initEnvelopeParticles() {
  const pContainer = document.getElementById('envelope-particles');
  pContainer.innerHTML = '';
  const isMobile = window.innerWidth < 1024 || ('ontouchstart' in window);
  const pCount = isMobile ? 6 : 14;

  for (let i = 0; i < pCount; i++) {
    const p = document.createElement('div');
    p.className = 'gold-particle';
    const size = Math.random() * 4 + 2;
    p.style.width = size + 'px';
    p.style.height = size + 'px';
    p.style.left = Math.random() * 100 + '%';
    p.style.top = Math.random() * 100 + '%';
    p.style.opacity = Math.random() * 0.5 + 0.1;
    const duration = Math.random() * 6 + 4;
    const delay = Math.random() * -6;
    p.style.animation = `floatParticle ${duration}s linear infinite`;
    p.style.animationDelay = delay + 's';
    pContainer.appendChild(p);
  }
}

/**
 * Membuat efek ledakan partikel di posisi segel lilin saat diklik.
 * @param {number} x - Posisi horizontal pusat ledakan (px dari kiri)
 * @param {number} y - Posisi vertikal pusat ledakan (px dari atas)
 */
function createSealBurst(x, y) {
  const container = document.getElementById('envelope-particles');
  const particleCount = 25;
  for (let i = 0; i < particleCount; i++) {
    const p = document.createElement('div');
    p.className = 'absolute bg-[#d4a853] rounded-full pointer-events-none z-20';
    const size = Math.random() * 4 + 2;
    p.style.width = size + 'px';
    p.style.height = size + 'px';
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 150 + 50;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;
    container.appendChild(p);

    // Animasi partikel terbang menjauh + gravitasi + fade out
    let start = null;
    function anim(timestamp) {
      if (!start) start = timestamp;
      const progress = (timestamp - start) / 1000;
      if (progress < 1) {
        p.style.transform = `translate(${vx * progress}px, ${vy * progress + (progress * progress * 80)}px)`;
        p.style.opacity = 1 - progress;
        requestAnimationFrame(anim);
      } else {
        p.remove();
      }
    }
    requestAnimationFrame(anim);
  }
}

/**
 * Membuat kelopak bunga mawar jatuh dari atas layar (efek romantis).
 * Jumlah kelopak dikurangi di mobile.
 */
function createRosePetals() {
  const isMob = 'ontouchstart' in window;
  const particleCount = isMob ? 12 : 28;
  for (let i = 0; i < particleCount; i++) {
    const petal = document.createElement('div');
    petal.className = 'rose-petal';
    petal.style.left = Math.random() * 100 + 'vw';
    petal.style.scale = Math.random() * 0.8 + 0.6;
    const duration = Math.random() * 3 + 3;
    const delay = Math.random() * 2;
    petal.style.animationDuration = duration + 's';
    petal.style.animationDelay = delay + 's';
    const colors = [
      'radial-gradient(ellipse at center, #ff758f 0%, #d90429 100%)',
      'radial-gradient(ellipse at center, #ff8da1 0%, #9d0208 100%)',
      'radial-gradient(ellipse at center, #f4e8c1 0%, #d4a853 100%)'
    ];
    petal.style.background = colors[Math.floor(Math.random() * colors.length)];
    document.body.appendChild(petal);
    setTimeout(() => petal.remove(), (duration + delay) * 1000);
  }
}

/**
 * Menjalankan alur animasi membuka amplop:
 * 1. Segel meledak
 * 2. Flap amplop terbuka
 * 3. Kartu naik ke atas
 * 4. Tombol "Lanjutkan" muncul
 */
function openEnvelopeWorkflow(e) {
  if (envelopeOpened) return; // cegah dobel
  envelopeOpened = true;

  const seal = document.getElementById('envelope-seal');
  const flap = document.getElementById('envelope-flap');
  const card = document.getElementById('envelope-card');
  const element = document.getElementById('envelope-element');
  const instruction = document.getElementById('envelope-instruction');

  // Hentikan animasi mengambang amplop
  element.style.animation = 'none';

  // Ledakan partikel di posisi segel
  const rect = seal.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  seal.classList.add('split');
  createSealBurst(x, y);

  // Flap amplop terbuka setelah 400ms
  setTimeout(() => { flap.classList.add('open'); }, 400);

  // Kartu keluar + kelopak jatuh setelah 1 detik
  setTimeout(() => {
    card.classList.add('reveal');
    createRosePetals();
  }, 1000);

  // Tombol "Lanjutkan" muncul setelah 1.8 detik
  setTimeout(() => {
    const bukaBtn = document.getElementById('card-buka-btn');
    bukaBtn.classList.remove('opacity-0', 'pointer-events-none', 'translate-y-2');
    instruction.textContent = "Lanjutkan halaman berikutnya";
  }, 1800);
}

/* Pasang event klik amplop */
document.addEventListener('DOMContentLoaded', async () => {
  // === LOADING OVERLAY ===
  // Tampilkan animasi loading bergaya batik/kawung saat data dimuat
  const loadingOverlay = document.createElement('div');
  loadingOverlay.id = 'fb-loading-overlay';
  loadingOverlay.style.cssText = `
    position:fixed;inset:0;z-index:9999;background:#0a0604;
    display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;
  `;
  loadingOverlay.innerHTML = `
    <style>
      @keyframes _ld_rotatering { to { transform: rotate(360deg); } }
      @keyframes _ld_rotateringreverse { to { transform: rotate(-360deg); } }
      @keyframes _ld_pulse {
        0%,100% { opacity:0.4; transform:scale(0.92); }
        50%      { opacity:1;   transform:scale(1.06); }
      }
      @keyframes _ld_orbitdot {
        from { transform: rotate(0deg) translateX(38px) rotate(0deg); }
        to   { transform: rotate(360deg) translateX(38px) rotate(-360deg); }
      }
      @keyframes _ld_fadetext {
        0%,100% { opacity:0.3; letter-spacing:0.35em; }
        50%      { opacity:0.8; letter-spacing:0.42em; }
      }
      @keyframes _ld_sparklin {
        0%,100% { opacity:0; transform:scale(0) rotate(0deg); }
        50%      { opacity:1; transform:scale(1) rotate(180deg); }
      }
    </style>
    <!-- Cincin orbit luar -->
    <div style="position:absolute;width:150px;height:150px;border-radius:50%;
      border:1px dashed rgba(212,168,83,0.18);
      animation:_ld_rotatering 18s linear infinite;pointer-events:none;"></div>
    <!-- Spinner utama -->
    <div style="position:relative;width:110px;height:110px;z-index:2;">
      <div style="position:absolute;inset:0;border-radius:50%;
        border:1.5px solid transparent;
        border-top-color:rgba(212,168,83,0.9);
        border-right-color:rgba(212,168,83,0.3);
        animation:_ld_rotatering 1.6s cubic-bezier(0.6,0,0.4,1) infinite;"></div>
      <div style="position:absolute;inset:14px;border-radius:50%;
        border:1px solid transparent;
        border-bottom-color:rgba(180,130,50,0.7);
        border-left-color:rgba(180,130,50,0.2);
        animation:_ld_rotateringreverse 2.2s cubic-bezier(0.6,0,0.4,1) infinite;"></div>
      <!-- Motif kawung di tengah -->
      <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;
        animation:_ld_pulse 2.4s ease-in-out infinite;">
        <svg width="48" height="48" viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg">
          <g fill="none" stroke="rgba(212,168,83,0.85)" stroke-width="1.2">
            <ellipse cx="40" cy="20" rx="11" ry="17"/>
            <ellipse cx="40" cy="60" rx="11" ry="17"/>
            <ellipse cx="20" cy="40" rx="17" ry="11"/>
            <ellipse cx="60" cy="40" rx="17" ry="11"/>
            <circle cx="40" cy="40" r="5.5"/>
            <circle cx="40" cy="40" r="2.5" stroke-width="0.8"/>
          </g>
        </svg>
      </div>
      <!-- Titik orbit -->
      <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;">
        <div style="width:6px;height:6px;border-radius:50%;
          background:radial-gradient(circle,#ffe88a,#d4a030);
          box-shadow:0 0 8px 3px rgba(212,168,50,0.6);
          animation:_ld_orbitdot 2s linear infinite;"></div>
      </div>
    </div>
    <!-- Teks loading -->
    <p style="font-family:'Poppins',sans-serif;font-size:9.5px;font-weight:500;
      color:rgba(212,168,83,0.6);letter-spacing:0.35em;text-transform:uppercase;
      margin-top:6px;position:relative;z-index:2;
      animation:_ld_fadetext 2.4s ease-in-out infinite;">
      ✦ &nbsp; F O R &nbsp; Y O U &nbsp; ✦
    </p>
  `;
  document.body.appendChild(loadingOverlay);

  // Muat data lalu tampilkan ke DOM
  await loadSiteData();
  applyDataToDOM();

  // Fade out loading overlay
  loadingOverlay.style.transition = 'opacity 1s ease';
  loadingOverlay.style.opacity = '0';
  setTimeout(() => loadingOverlay.remove(), 1000);

  // Inisialisasi efek amplop
  initEnvelopeParticles();
  setTimeout(() => {
    document.getElementById('envelope-title-top').classList.remove('opacity-0');
  }, 300);

  // Pasang event klik amplop
  const envelopeElement = document.getElementById('envelope-element');
  envelopeElement.addEventListener('click', openEnvelopeWorkflow);

  // Inisialisasi animasi buket bunga
  initBouquetPhysics();

  // === TOMBOL MUSIK NUDGE ===
  // Tombol floating kecil untuk memulai musik (diperlukan interaksi user pertama)
  let musicStarted = false;
  const musicNudge = document.createElement('div');
  musicNudge.id = 'music-nudge-btn';
  musicNudge.innerHTML = `<i class="fa-solid fa-music" style="font-size:13px;margin-right:6px;"></i>`;
  musicNudge.style.cssText = `
    position:fixed;bottom:90px;right:20px;z-index:9998;
    background:rgba(212,168,83,0.15);border:1px solid rgba(212,168,83,0.4);
    color:#d4a853;font-family:'Poppins',sans-serif;font-size:11px;font-weight:600;
    letter-spacing:0.08em;padding:8px 14px;border-radius:50px;cursor:pointer;
    backdrop-filter:blur(8px);transition:opacity 0.4s,transform 0.4s;
    animation:nudgePulse 2s ease-in-out infinite;
  `;
  const nudgeStyle = document.createElement('style');
  nudgeStyle.textContent = `@keyframes nudgePulse{0%,100%{box-shadow:0 0 0 0 rgba(212,168,83,0.3)}50%{box-shadow:0 0 0 8px rgba(212,168,83,0)}}`;
  document.head.appendChild(nudgeStyle);
  document.body.appendChild(musicNudge);

  /**
   * Memulai musik saat interaksi pertama user dan menyembunyikan tombol nudge.
   */
  function startMusic() {
    if (musicStarted) return;
    musicStarted = true;
    musicNudge.style.opacity = '0';
    musicNudge.style.transform = 'translateY(10px)';
    setTimeout(() => musicNudge.remove(), 400);
    pendingPlay = true;
    // Coba init player jika belum (misal Firebase baru selesai setelah klik)
    tryInitYTPlayer();
    if (!audioIsPlaying && ytReady && ytPlayer) {
      try { ytPlayer.playVideo(); pendingPlay = false; } catch (e) {}
    }
  }
  musicNudge.addEventListener('click', startMusic);
  document.addEventListener('click', startMusic, { once: true });
  document.addEventListener('touchstart', startMusic, { once: true, passive: true });

  // Pasang event tutup lightbox video
  const vlbClose = document.getElementById('video-lightbox-close');
  const vlb = document.getElementById('video-lightbox');
  if (vlbClose) vlbClose.addEventListener('click', closeVideoLightbox);
  if (vlb) vlb.addEventListener('click', function (e) {
    if (e.target === vlb) closeVideoLightbox();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeVideoLightbox();
  });
});

/* ---------------------------------------------------------------
   6. TRANSISI KE HALAMAN UTAMA
--------------------------------------------------------------- */

/**
 * Event tombol "Lanjutkan" di kartu amplop.
 * Menyembunyikan layar amplop dan menampilkan konten utama.
 */
document.getElementById('card-buka-btn').addEventListener('click', (e) => {
  e.stopPropagation();
  const envelopeScreen = document.getElementById('envelope-screen');
  const mainContent = document.getElementById('main-content');

  envelopeScreen.classList.add('opacity-0', 'pointer-events-none');
  mainContent.classList.remove('hidden');

  // Langsung putar musik saat user klik Lanjutkan (user gesture = browser izinkan)
  pendingPlay = true;
  tryInitYTPlayer();
  if (!audioIsPlaying && ytReady && ytPlayer) {
    try { ytPlayer.playVideo(); pendingPlay = false; } catch (_) {}
  }

  setTimeout(() => {
    envelopeScreen.style.display = 'none';
    mainContent.classList.add('opacity-100');
    initHeroTextReveal();
    triggerHeroTextReveal();
  }, 1000);
});

/* ---------------------------------------------------------------
   7. ANIMASI TEKS HERO
--------------------------------------------------------------- */

/**
 * Menyiapkan animasi teks judul hero dengan membungkus
 * setiap huruf dalam tag <span> yang siap dianimasikan.
 */
function initHeroTextReveal() {
  const heading = document.getElementById('hero-heading');
  if (!heading) return;
  const text = heading.textContent.trim();
  heading.innerHTML = '';
  [...text].forEach((char, i) => {
    const span = document.createElement('span');
    span.textContent = char === ' ' ? '\u00A0' : char;
    span.className = 'inline-block translate-y-8 opacity-0 transition-all duration-700 reveal-letter';
    span.style.transitionDelay = `${i * 35}ms`; // delay bertingkat per huruf
    heading.appendChild(span);
  });
}

/**
 * Memicu animasi reveal pada semua huruf teks hero
 * (menghapus kelas opacity-0 dan translate agar muncul dari bawah).
 */
function triggerHeroTextReveal() {
  const letters = document.querySelectorAll('.reveal-letter');
  letters.forEach(span => {
    span.classList.remove('translate-y-8', 'opacity-0');
    span.classList.add('translate-y-0', 'opacity-100');
  });
}

/* ---------------------------------------------------------------
   8. GALERI FOTO – DRAG & DROP
--------------------------------------------------------------- */

/* Variabel state galeri */
let track = document.getElementById('gallery-track');
let viewport = document.getElementById('gallery-viewport');
let isDragging = false;
let startX = 0;
let currentTranslate = 0;
let prevTranslate = 0;
let velocity = 0;
let lastX = 0;
let lastTime = 0;
let animationId = 0;
let swingAngle = 0;

/**
 * Merender semua foto galeri sebagai kartu polaroid yang bisa di-drag.
 * Kartu memiliki sudut rotasi acak dan bisa diklik untuk lightbox.
 */
function renderGallery() {
  track = document.getElementById('gallery-track');
  viewport = document.getElementById('gallery-viewport');
  if (!track) return;
  track.innerHTML = '';
  if (!siteData.gallery_photos || siteData.gallery_photos.length === 0) return;

  siteData.gallery_photos.forEach((photo, i) => {
    const baseAngle = (Math.random() * 8) - 4; // rotasi acak -4 hingga +4 derajat
    const card = document.createElement('div');
    card.className = 'polaroid-card relative shrink-0 flex flex-col bg-white p-3 pb-8 w-56 rounded shadow-xl select-none transition-shadow duration-300 hover:shadow-2xl';
    card.style.transform = `rotate(${baseAngle}deg)`;
    card.setAttribute('data-base-rot', baseAngle);
    card.setAttribute('data-index', i);
    card.innerHTML = `
      <div class="wooden-peg"></div>
      <div class="w-full h-44 bg-zinc-900 overflow-hidden rounded-sm relative pointer-events-none">
        <img src="${photo.url}" alt="${photo.caption}" class="w-full h-full object-cover select-none pointer-events-none" loading="lazy">
      </div>
      <div class="text-zinc-800 text-center font-caveat text-2xl mt-4 select-none pointer-events-none leading-none">${photo.caption}</div>
    `;
    // Klik untuk buka lightbox (hanya jika tidak sedang di-drag)
    card.addEventListener('click', (e) => {
      if (Math.abs(velocity) > 0.08) return;
      openLightbox(photo.url);
    });
    track.appendChild(card);
  });

  // Reset posisi
  currentTranslate = 0;
  prevTranslate = 0;
  track.style.transform = 'translateX(0px)';
}

/**
 * Mulai drag galeri saat mouse/sentuhan dimulai.
 * @param {number} x - Posisi horizontal awal drag
 */
function handleDragStart(x) {
  isDragging = true;
  startX = x;
  lastX = x;
  lastTime = performance.now();
  velocity = 0;
  cancelAnimationFrame(animationId);
  viewport.style.cursor = 'grabbing';
}

/**
 * Update posisi galeri saat drag berlangsung.
 * Menerapkan resistensi di ujung (rubber band effect).
 * @param {number} x - Posisi horizontal saat ini
 */
function handleDragMove(x) {
  if (!isDragging || !viewport || !track) return;
  const dx = x - startX;
  currentTranslate = prevTranslate + dx;

  // Batasan kanan dan kiri dengan efek rubber band
  const minTranslate = viewport.clientWidth - track.scrollWidth - 80;
  const maxTranslate = 80;
  if (currentTranslate > maxTranslate) {
    currentTranslate = maxTranslate + (currentTranslate - maxTranslate) * 0.3;
  } else if (currentTranslate < minTranslate) {
    currentTranslate = minTranslate + (currentTranslate - minTranslate) * 0.3;
  }

  // Hitung kecepatan (velocity) untuk efek inertia
  const now = performance.now();
  const dt = now - lastTime;
  if (dt > 0) { velocity = (x - lastX) / dt; }
  lastX = x;
  lastTime = now;

  // Sudut ayun kartu berdasarkan kecepatan
  swingAngle = Math.min(Math.max(velocity * 12, -7), 7);
  updateTrackPosition();
}

/**
 * Menghentikan drag dan menerapkan efek inersia (momentum).
 * Galeri terus bergerak perlahan dengan perlambatan gesekan.
 */
function handleDragEnd() {
  if (!isDragging || !viewport) return;
  isDragging = false;
  viewport.style.cursor = 'grab';
  prevTranslate = currentTranslate;

  const friction = 0.95;
  function decay() {
    if (Math.abs(velocity) > 0.03) {
      currentTranslate += velocity * 16;
      velocity *= friction;
      swingAngle *= friction;
      const minTranslate = viewport.clientWidth - track.scrollWidth;
      const maxTranslate = 0;
      if (currentTranslate > maxTranslate) {
        currentTranslate += (maxTranslate - currentTranslate) * 0.15;
        velocity = 0;
      } else if (currentTranslate < minTranslate) {
        currentTranslate += (minTranslate - currentTranslate) * 0.15;
        velocity = 0;
      }
      prevTranslate = currentTranslate;
      updateTrackPosition();
      animationId = requestAnimationFrame(decay);
    } else {
      swingAngle = 0;
      updateTrackPosition();
    }
  }
  animationId = requestAnimationFrame(decay);
}

/**
 * Menerapkan transform translateX dan rotasi kartu ke DOM.
 * Dipanggil setiap frame saat drag atau inersia.
 */
function updateTrackPosition() {
  if (!track) return;
  track.style.transform = `translateX(${currentTranslate}px)`;
  const cards = track.querySelectorAll('.polaroid-card');
  cards.forEach(card => {
    const baseRot = parseFloat(card.getAttribute('data-base-rot') || '0');
    card.style.transform = `rotate(${baseRot + swingAngle}deg)`;
  });
}

/* Pasang event listener drag galeri */
if (viewport) {
  viewport.addEventListener('mousedown', (e) => handleDragStart(e.clientX));
  viewport.addEventListener('touchstart', (e) => handleDragStart(e.touches[0].clientX), { passive: true });
  viewport.addEventListener('touchmove', (e) => handleDragMove(e.touches[0].clientX), { passive: true });
  viewport.addEventListener('touchend', () => handleDragEnd());
}
window.addEventListener('mousemove', (e) => { if (viewport) handleDragMove(e.clientX); }, { passive: true });
window.addEventListener('mouseup', () => { if (viewport) handleDragEnd(); });

/* ---------------------------------------------------------------
   9. LIGHTBOX FOTO
--------------------------------------------------------------- */

const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxClose = document.getElementById('lightbox-close');

/**
 * Membuka lightbox untuk menampilkan foto dalam ukuran penuh.
 * @param {string} url - URL foto yang akan ditampilkan
 */
function openLightbox(url) {
  lightboxImg.src = url;
  lightbox.classList.remove('hidden');
  setTimeout(() => {
    lightboxImg.classList.remove('scale-95', 'opacity-0');
    lightboxImg.classList.add('scale-100', 'opacity-100');
  }, 50);
}

/**
 * Menutup lightbox foto dengan animasi fade + scale out.
 */
function closeLightbox() {
  lightboxImg.classList.remove('scale-100', 'opacity-100');
  lightboxImg.classList.add('scale-95', 'opacity-0');
  setTimeout(() => { lightbox.classList.add('hidden'); }, 300);
}

lightboxClose.addEventListener('click', closeLightbox);
lightbox.addEventListener('click', (e) => { if (e.target === lightbox) closeLightbox(); });

/* ---------------------------------------------------------------
   10. PEMUTAR MUSIK (YouTube IFrame API)
--------------------------------------------------------------- */

let currentSongIndex = 0;   // indeks lagu aktif
let audioIsPlaying = false;  // status play/pause
let ytPlayer = null;         // instance YouTube IFrame Player
let ytReady = false;         // apakah YT API sudah siap
let ytProgressInterval = null; // interval untuk update progress bar
let pendingPlay = false;     // apakah ada permintaan play yang tertunda

/* Muat YouTube IFrame API secara asinkron */
let ytApiReady = false;
let ytPlayerInited = false;

function tryInitYTPlayer() {
  if (!ytApiReady || ytPlayerInited) return;
  if (!siteData || !siteData.playlist || !siteData.playlist[0]) return;
  ytPlayerInited = true;
  const firstYtId = siteData.playlist[0].ytId;
  ytPlayer = new YT.Player('yt-player-hidden', {
    height: '1', width: '1',
    videoId: firstYtId,
    playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, rel: 0, playsinline: 1 },
    events: {
      onReady: function (e) {
        ytReady = true;
        updateVinylLabel(0);
        e.target.setVolume(80);
        if (pendingPlay) { try { e.target.playVideo(); } catch (_) { } pendingPlay = false; }
      },
      onStateChange: function (e) {
        if (e.data === YT.PlayerState.PLAYING) {
          audioIsPlaying = true; playIcon.className = 'fa-solid fa-pause';
          vinylDisc.classList.add('vinyl-spinning'); vinylDisc.classList.remove('vinyl-paused');
          tonearm.classList.add('playing'); renderPlaylist(); startProgressPolling();
        } else if (e.data === YT.PlayerState.PAUSED) {
          audioIsPlaying = false; playIcon.className = 'fa-solid fa-play';
          vinylDisc.classList.add('vinyl-paused'); tonearm.classList.remove('playing');
          renderPlaylist(); stopProgressPolling();
        } else if (e.data === YT.PlayerState.ENDED) {
          // Auto-next ke lagu berikutnya
          let nextIdx = (currentSongIndex + 1) % siteData.playlist.length;
          currentSongIndex = nextIdx;
          const nextTrack = siteData.playlist[nextIdx];
          updateVinylLabel(nextIdx);
          renderPlaylist();
          if (nextTrack.ytId) {
            ytPlayer.loadVideoById(nextTrack.ytId);
            setTimeout(() => { ytPlayer.playVideo(); }, 500);
          }
        }
      }
    }
  });
}

(function () {
  const tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(tag);
})();

/**
 * Callback dari YouTube IFrame API saat API siap digunakan.
 */
window.onYouTubeIframeAPIReady = function () {
  ytApiReady = true;
  tryInitYTPlayer();
  // Auto-play musik saat API ready (3 detik setelah page load)
  setTimeout(() => {
    if (ytReady && ytPlayer && !audioIsPlaying) {
      try {
        ytPlayer.playVideo();
        audioIsPlaying = true;
        playIcon.className = 'fa-solid fa-pause';
        vinylDisc.classList.add('vinyl-spinning');
        vinylDisc.classList.remove('vinyl-paused');
        tonearm.classList.add('playing');
        startProgressPolling();
      } catch (e) { }
    }
  }, 3000);
};

/**
 * Memulai polling progress bar setiap 1 detik.
 * Mengambil waktu saat ini dan durasi dari YouTube player.
 */
function startProgressPolling() {
  stopProgressPolling();
  ytProgressInterval = setInterval(() => {
    if (!ytPlayer || !ytReady) return;
    try {
      const cur = ytPlayer.getCurrentTime() || 0;
      const dur = ytPlayer.getDuration() || 0;
      if (dur > 0) {
        const pct = (cur / dur) * 100;
        progressFill.style.width = `${pct}%`;
        progressKnob.style.left = `calc(${pct}% - 6px)`;
        timeCurrent.textContent = formatTimeStr(cur);
        timeTotal.textContent = formatTimeStr(dur);
      }
    } catch (e) { }
  }, 1000);
}

/**
 * Menghentikan polling progress bar.
 */
function stopProgressPolling() {
  if (ytProgressInterval) {
    clearInterval(ytProgressInterval);
    ytProgressInterval = null;
  }
}

/**
 * Memperbarui label judul dan artis pada piringan vinyl.
 * @param {number} index - Indeks lagu di playlist
 */
function updateVinylLabel(index) {
  const track = siteData.playlist[index];
  document.getElementById('vinyl-title').textContent = track.title;
  document.getElementById('vinyl-artist').textContent = track.artist;
}

/**
 * Merender daftar playlist ke DOM.
 * Lagu aktif ditampilkan dengan indikator EQ bar.
 */
function renderPlaylist() {
  const container = document.getElementById('playlist-container');
  container.innerHTML = '';
  if (!siteData.playlist || siteData.playlist.length === 0) return;

  siteData.playlist.forEach((track, i) => {
    const isActive = i === currentSongIndex;
    const item = document.createElement('div');
    item.className = `flex items-center justify-between p-3.5 rounded-lg cursor-pointer transition-all border-l-[3px] ${isActive
      ? 'bg-[#d4a853]/5 border-[#d4a853] text-[#d4a853]'
      : 'border-transparent text-white/70 hover:bg-white/3'
      }`;

    // Indikator: nomor urut atau EQ bar animasi jika sedang diputar
    let leadIndicator = `<span class="text-xs text-white/30 w-6 font-sans">${i + 1}</span>`;
    if (isActive && audioIsPlaying) {
      leadIndicator = `
        <div class="flex items-end gap-[2px] w-6 h-3">
          <div class="eq-bar eq-bar-1"></div>
          <div class="eq-bar eq-bar-2"></div>
          <div class="eq-bar eq-bar-3"></div>
        </div>
      `;
    }

    item.innerHTML = `
      <div class="flex items-center gap-2 overflow-hidden mr-4 select-none">
        ${leadIndicator}
        <div class="truncate text-left">
          <div class="font-semibold text-sm md:text-base leading-none ${isActive ? 'text-[#d4a853]' : 'text-white'}">${track.title}</div>
          <div class="text-[11px] md:text-xs text-white/40 mt-1">${track.artist}</div>
        </div>
      </div>
      <span class="text-xs text-white/30 font-sans select-none">${track.duration || '3:00'}</span>
    `;

    // Klik: toggle play/pause jika lagu aktif, atau pindah lagu
    item.addEventListener('click', () => {
      if (isActive) {
        togglePlayAudio();
      } else {
        currentSongIndex = i;
        updateVinylLabel(i);
        progressFill.style.width = '0%';
        if (progressKnob) progressKnob.style.left = '-6px';
        timeCurrent.textContent = '0:00';
        timeTotal.textContent = track.duration || '0:00';
        renderPlaylist();
        if (ytReady && ytPlayer) {
          const vid = track.ytId || extractYtId(track.url || '');
          if (vid) { ytPlayer.loadVideoById(vid); }
        } else {
          pendingPlay = true;
        }
      }
    });
    container.appendChild(item);
  });
}

/**
 * Memuat lagu berdasarkan indeks, update label vinyl dan progress.
 * @param {number} index - Indeks lagu di playlist
 */
function loadSongTrack(index) {
  if (!siteData.playlist || siteData.playlist.length === 0) return;
  currentSongIndex = index;
  const track = siteData.playlist[index];
  updateVinylLabel(index);
  progressFill.style.width = '0%';
  progressKnob.style.left = '-6px';
  timeCurrent.textContent = '0:00';
  timeTotal.textContent = track.duration || '0:00';
  renderPlaylist();
  if (ytReady && ytPlayer) {
    const videoId = track.ytId || extractYtId(track.url || '');
    if (videoId) ytPlayer.loadVideoById(videoId);
  }
}

/* Referensi elemen kontrol musik */
const playBtn = document.getElementById('play-btn');
const playIcon = playBtn.querySelector('i');
const vinylDisc = document.getElementById('vinyl-disc');
const tonearm = document.getElementById('tonearm');

/** Meminta YouTube player untuk memutar video */
function playAudio() {
  if (!ytReady || !ytPlayer) { pendingPlay = true; return; }
  try { ytPlayer.playVideo(); } catch (e) { }
}

/** Meminta YouTube player untuk pause */
function pauseAudio() {
  if (!ytReady || !ytPlayer) return;
  try { ytPlayer.pauseVideo(); } catch (e) { }
}

/** Toggle play/pause berdasarkan status saat ini */
function togglePlayAudio() {
  if (audioIsPlaying) { pauseAudio(); } else { playAudio(); }
}

/** Memuat data lagu ke indeks tertentu tanpa memulai playback */
function loadTrack(index) {
  if (!siteData.playlist || siteData.playlist.length === 0) return;
  updateVinylLabel(index);
  currentSongIndex = index;
  renderPlaylist();
}

/* Event listener kontrol musik */
playBtn.addEventListener('click', togglePlayAudio);
document.getElementById('prev-btn').addEventListener('click', () => {
  let idx = currentSongIndex - 1;
  if (idx < 0) idx = siteData.playlist.length - 1;
  loadSongTrack(idx);
  playAudio();
});
document.getElementById('next-btn').addEventListener('click', () => {
  let idx = (currentSongIndex + 1) % siteData.playlist.length;
  loadSongTrack(idx);
  playAudio();
});

/* Referensi elemen progress bar */
const progressBar = document.getElementById('progress-bar');
const progressFill = document.getElementById('progress-fill');
const progressKnob = document.getElementById('progress-knob');
const timeCurrent = document.getElementById('timestamp-current');
const timeTotal = document.getElementById('timestamp-total');

/**
 * Memformat detik menjadi string M:SS.
 * @param {number} seconds - Jumlah detik
 * @returns {string} Format waktu "M:SS"
 */
function formatTimeStr(seconds) {
  if (isNaN(seconds) || !isFinite(seconds)) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

/* Klik progress bar untuk seek ke posisi tertentu */
progressBar.addEventListener('click', (e) => {
  if (!ytReady || !ytPlayer) return;
  const rect = progressBar.getBoundingClientRect();
  const pct = (e.clientX - rect.left) / rect.width;
  try {
    const dur = ytPlayer.getDuration();
    if (dur) ytPlayer.seekTo(pct * dur, true);
  } catch (e) { }
});

/* ---------------------------------------------------------------
   11. VIDEO – RENDER & LIGHTBOX
--------------------------------------------------------------- */

/**
 * Membangun objek embed untuk berbagai sumber video:
 * YouTube, Vimeo, Google Drive, atau file MP4 langsung.
 * @param {Object} video - Objek video {ytId, url, title, caption}
 * @returns {{type: string, src: string}|null} Objek embed atau null jika tidak valid
 */
function buildVideoEmbed(video) {
  var ytId = video.ytId || '';
  var url = video.url || '';

  // YouTube dari ytId langsung
  if (ytId) {
    return {
      type: 'iframe',
      src: 'https://www.youtube-nocookie.com/embed/' + ytId +
        '?rel=0&controls=1&modestbranding=1&playsinline=1&loop=1&playlist=' + ytId + '&autoplay=1&mute=1'
    };
  }

  // YouTube dari URL
  if (/youtu\.be|youtube\.com/i.test(url)) {
    var id = extractYtId(url);
    if (id) {
      return {
        type: 'iframe',
        src: 'https://www.youtube-nocookie.com/embed/' + id +
          '?rel=0&controls=1&modestbranding=1&playsinline=1&loop=1&playlist=' + id + '&autoplay=1&mute=1'
      };
    }
  }

  // Vimeo
  if (/vimeo\.com/i.test(url)) {
    var vmMatch = url.match(/vimeo\.com\/(\d+)/);
    if (vmMatch) {
      return {
        type: 'iframe',
        src: 'https://player.vimeo.com/video/' + vmMatch[1] +
          '?title=0&byline=0&portrait=0'
      };
    }
  }

  // Google Drive
  if (/drive\.google\.com/i.test(url)) {
    var gdMatch = url.match(/\/d\/([\w-]+)/);
    if (gdMatch) {
      return {
        type: 'iframe',
        src: 'https://drive.google.com/file/d/' + gdMatch[1] + '/preview'
      };
    }
  }

  // File video langsung (mp4, webm, dll)
  if (/\.(mp4|webm|ogg|mov|mkv)(\?|$)/i.test(url)) {
    return { type: 'video', src: url };
  }

  // URL umum lainnya
  if (url) { return { type: 'iframe', src: url }; }

  return null;
}

/**
 * Merender semua video ke grid di halaman utama.
 * Menampilkan pesan kosong jika tidak ada video.
 */
function renderVideos() {
  const grid = document.getElementById('video-grid');
  const emptyState = document.getElementById('video-empty-state');
  if (!grid) return;
  grid.innerHTML = '';

  const videos = siteData.videos || [];
  if (videos.length === 0) {
    if (emptyState) emptyState.classList.remove('hidden');
    return;
  }
  if (emptyState) emptyState.classList.add('hidden');

  videos.forEach(function (video, i) {
    var embed = buildVideoEmbed(video);
    var card = document.createElement('div');
    card.className = 'video-card group relative rounded-xl overflow-hidden scroll-reveal';
    card.style.cssText = 'background:#0d0208;border:1px solid rgba(255,255,255,0.06);box-shadow:0 8px 32px rgba(0,0,0,0.5);';

    var playerHTML = '';
    if (embed) {
      if (embed.type === 'iframe') {
        playerHTML = '<iframe src="' + embed.src + '"' +
          ' class="absolute inset-0 w-full h-full"' +
          ' frameborder="0"' +
          ' allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"' +
          ' allowfullscreen loading="lazy">' +
          '</iframe>';
      } else {
        playerHTML = '<video src="' + embed.src + '"' +
          ' class="absolute inset-0 w-full h-full object-cover"' +
          ' playsinline controls loop autoplay muted>' +
          '</video>';
      }
    } else {
      playerHTML = '<div class="absolute inset-0 flex flex-col items-center justify-center">' +
        '<i class="fa-solid fa-film text-[#d4a853]/30 text-3xl mb-2"></i>' +
        '<span class="font-poppins text-white/20 text-xs">URL tidak valid</span>' +
        '</div>';
    }

    card.innerHTML =
      '<div class="relative w-full" style="padding-bottom:56.25%;">' +
      playerHTML +
      '</div>' +
      '<div class="p-4" style="background:rgba(13,2,8,0.95);">' +
      '<p class="font-playfair text-white text-base leading-snug truncate">' + (video.title || 'Video') + '</p>' +
      (video.caption ? '<p class="font-poppins text-xs text-white/45 mt-1 leading-relaxed font-light italic">' + video.caption + '</p>' : '') +
      '</div>';
    grid.appendChild(card);
  });
}

/**
 * Membuka lightbox untuk memutar video YouTube secara fullscreen.
 * @param {Object} video - Objek video dengan ytId, title, caption
 */
function openVideoLightbox(video) {
  var lb = document.getElementById('video-lightbox');
  var iframe = document.getElementById('video-lightbox-iframe');
  var titleEl = document.getElementById('video-lightbox-title');
  var captionEl = document.getElementById('video-lightbox-caption');
  if (!lb || !iframe) return;
  var ytId = video.ytId || '';
  iframe.src = ytId ? 'https://www.youtube-nocookie.com/embed/' + ytId + '?rel=0' : '';
  if (titleEl) titleEl.textContent = video.title || '';
  if (captionEl) captionEl.textContent = video.caption || '';
  lb.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

/**
 * Menutup lightbox video dan menghentikan pemutaran iframe.
 */
function closeVideoLightbox() {
  var lb = document.getElementById('video-lightbox');
  var iframe = document.getElementById('video-lightbox-iframe');
  if (iframe) iframe.src = ''; // Hentikan video dengan reset src
  if (lb) lb.classList.add('hidden');
  document.body.style.overflow = '';
}

/**
 * Merender daftar video di panel admin.
 * Menampilkan thumbnail, judul, ytId, dan tombol hapus.
 */
function renderAdminVideosList() {
  var container = document.getElementById('admin-videos-list');
  if (!container) return;
  container.innerHTML = '';

  var videos = siteData.videos || [];
  if (videos.length === 0) {
    container.innerHTML = '<p class="text-xs text-white/30 italic font-poppins py-4 text-center">Belum ada video. Tambahkan di atas.</p>';
    return;
  }

  videos.forEach(function (video, i) {
    var ytId = video.ytId || '';
    var thumb = ytId ? 'https://img.youtube.com/vi/' + ytId + '/default.jpg' : '';
    var item = document.createElement('div');
    item.className = 'flex items-center gap-4 bg-zinc-900 p-3 rounded-lg border border-white/5';
    item.innerHTML =
      (thumb ? '<img src="' + thumb + '" class="w-16 h-10 object-cover rounded shadow shrink-0">' :
        '<div class="w-16 h-10 bg-zinc-800 rounded flex items-center justify-center shrink-0"><i class="fa-solid fa-film text-white/20"></i></div>') +
      '<div class="flex-1 min-w-0">' +
      '<p class="text-sm text-white font-medium truncate">' + (video.title || 'Video') + '</p>' +
      '<p class="text-xs text-white/30 font-mono truncate mt-0.5">ytId: ' + (ytId || '-') + '</p>' +
      (video.caption ? '<p class="text-xs text-white/40 truncate italic">' + video.caption + '</p>' : '') +
      '</div>' +
      '<button onclick="deleteVideo(' + i + ')" class="w-8 h-8 rounded bg-red-950/40 border border-red-900/30 hover:bg-red-900/40 text-red-400 flex items-center justify-center cursor-pointer text-xs shrink-0"><i class="fa-solid fa-trash"></i></button>';
    container.appendChild(item);
  });
}

/**
 * Menghapus video berdasarkan indeks, simpan, dan re-render.
 * @param {number} index - Indeks video di array siteData.videos
 */
window.deleteVideo = async function (index) {
  if (!confirm('Hapus video ini?')) return;
  siteData.videos = siteData.videos || [];
  siteData.videos.splice(index, 1);
  await saveSiteData();
  renderAdminVideosList();
  renderVideos();
};

/* ---------------------------------------------------------------
   12. COUNTDOWN TIMER (Durasi Bersama)
--------------------------------------------------------------- */

/**
 * Menghitung dan menampilkan selisih waktu sejak tanggal jadian.
 * Diperbarui setiap 1 detik menggunakan setInterval.
 */
function updateCountdownTimer() {
  const annivStr = siteData.anniversary_date || "2024-01-01";
  const anniversary = new Date(annivStr + "T00:00:00");
  const now = new Date();
  let diff = now - anniversary;
  if (diff < 0) diff = 0; // jaga-jaga jika tanggal di masa depan

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);

  document.getElementById('timer-days').textContent = days;
  document.getElementById('timer-hours').textContent = hours;
  document.getElementById('timer-minutes').textContent = minutes;
  document.getElementById('timer-seconds').textContent = seconds;
}
setInterval(updateCountdownTimer, 1000);
updateCountdownTimer();

/* ---------------------------------------------------------------
   13. KURSOR KUSTOM
--------------------------------------------------------------- */

const cursorDot = document.getElementById('custom-cursor-dot');
const cursorRing = document.getElementById('custom-cursor-ring');
let mX = -100, mY = -100;   // posisi mouse
let ringX = -100, ringY = -100; // posisi ring (lag/ekor)

/** Deteksi apakah perangkat touch-only (tidak ada hover) */
var _isTouchOnly = ('ontouchstart' in window) && !window.matchMedia('(hover:hover)').matches;

if (!_isTouchOnly) {
  // Titik kursor mengikuti mouse secara langsung
  window.addEventListener('mousemove', (e) => {
    mX = e.clientX;
    mY = e.clientY;
    if (cursorDot) {
      cursorDot.style.transform = `translate(${mX - 3}px, ${mY - 3}px)`;
    }
  }, { passive: true });
}

if (!_isTouchOnly) {
  var _lastCursorFrame = 0;
  /**
   * Animasi ring kursor yang mengikuti mouse dengan efek lag (smooth).
   * Menggunakan interpolasi linier agar terasa melayang.
   * @param {number} ts - Timestamp dari requestAnimationFrame
   */
  function animateCursorRing(ts) {
    if (cursorRing) {
      if (ts - _lastCursorFrame >= 16) { // ~60fps
        _lastCursorFrame = ts;
        ringX += (mX - ringX) * 0.16; // interpolasi 16%
        ringY += (mY - ringY) * 0.16;
        cursorRing.style.transform = `translate(${ringX - 17.5}px, ${ringY - 17.5}px)`;
      }
    }
    requestAnimationFrame(animateCursorRing);
  }
  requestAnimationFrame(animateCursorRing);
}

/* Efek hover kursor pada elemen interaktif */
const activeHoverable = 'a, button, [role="button"], .polaroid-card, .wax-seal, #gallery-viewport';
if (!_isTouchOnly) {
  document.addEventListener('mouseover', (e) => {
    if (e.target.closest(activeHoverable)) {
      cursorRing.style.width = '50px';
      cursorRing.style.height = '50px';
      cursorRing.style.borderColor = 'rgba(212, 168, 83, 0.8)';
    }
  }, { passive: true });
  document.addEventListener('mouseout', (e) => {
    if (e.target.closest(activeHoverable)) {
      cursorRing.style.width = '35px';
      cursorRing.style.height = '35px';
      cursorRing.style.borderColor = 'rgba(212, 168, 83, 0.4)';
    }
  }, { passive: true });
}

/* ---------------------------------------------------------------
   14. SCROLL REVEAL ANIMATION
--------------------------------------------------------------- */

/**
 * Menginisialisasi IntersectionObserver untuk elemen .scroll-reveal.
 * Elemen akan muncul dengan animasi saat memasuki viewport.
 */
function initScrollReveal() {
  const options = { threshold: 0.05, rootMargin: '0px 0px -20px 0px' };
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target); // hentikan observasi setelah muncul
      }
    });
  }, options);
  document.querySelectorAll('.scroll-reveal').forEach(el => observer.observe(el));
}

/* ---------------------------------------------------------------
   15. PANEL ADMIN
--------------------------------------------------------------- */

/* Pemicu admin: klik 7 kali pada teks footer */
let clickCount = 0;
let clickResetTimer;
document.getElementById('admin-trigger').addEventListener('click', (e) => {
  e.preventDefault();
  clickCount++;
  clearTimeout(clickResetTimer);
  if (clickCount >= 7) {
    clickCount = 0;
    openPasswordModal();
  } else {
    // Reset hitungan jika tidak ada klik dalam 3 detik
    clickResetTimer = setTimeout(() => { clickCount = 0; }, 3000);
  }
});

const pModal = document.getElementById('password-modal');
const pInput = document.getElementById('admin-password-input');

/** Membuka modal input kata sandi admin */
function openPasswordModal() {
  pInput.value = '';
  pModal.classList.remove('hidden');
  pInput.focus();
}

document.getElementById('password-close-btn').addEventListener('click', () => {
  pModal.classList.add('hidden');
});
document.getElementById('password-submit-btn').addEventListener('click', checkAdminPassword);
pInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') checkAdminPassword();
});

/**
 * Memverifikasi kata sandi admin yang dimasukkan.
 * Jika benar, buka panel admin. Jika salah, tutup modal saja.
 */
function checkAdminPassword() {
  const correctPass = siteData.password || "wiwil2024";
  if (pInput.value.toLowerCase().trim() === correctPass.toLowerCase().trim()) {
    pModal.classList.add('hidden');
    openAdminPanel();
  } else {
    pModal.classList.add('hidden');
  }
}

const adminPanel = document.getElementById('admin-panel');

/** Membuka panel admin dan mengisi semua field dengan data saat ini */
function openAdminPanel() {
  adminPanel.classList.remove('hidden');
  populateAdminFields();
  switchAdminTab('foto');
}

document.getElementById('admin-close-btn').addEventListener('click', () => {
  adminPanel.classList.add('hidden');
});

/* Referensi tombol dan konten tab admin */
const tabButtons = {
  foto: document.getElementById('tab-btn-foto'),
  video: document.getElementById('tab-btn-video'),
  musik: document.getElementById('tab-btn-musik'),
  teks: document.getElementById('tab-btn-teks'),
  pengaturan: document.getElementById('tab-btn-pengaturan')
};
const tabContents = {
  foto: document.getElementById('admin-tab-foto'),
  video: document.getElementById('admin-tab-video'),
  musik: document.getElementById('admin-tab-musik'),
  teks: document.getElementById('admin-tab-teks'),
  pengaturan: document.getElementById('admin-tab-pengaturan')
};

/**
 * Mengganti tab aktif di panel admin.
 * @param {string} target - Kunci tab yang ingin ditampilkan ('foto', 'video', dll)
 */
function switchAdminTab(target) {
  for (let key in tabButtons) {
    if (key === target) {
      tabButtons[key].classList.add('border-[#d4a853]', 'text-[#d4a853]');
      tabButtons[key].classList.remove('border-transparent', 'text-white/60');
      tabContents[key].classList.remove('hidden');
    } else {
      tabButtons[key].classList.remove('border-[#d4a853]', 'text-[#d4a853]');
      tabButtons[key].classList.add('border-transparent', 'text-white/60');
      tabContents[key].classList.add('hidden');
    }
  }
}

/* Pasang event klik tab */
for (let key in tabButtons) {
  tabButtons[key].addEventListener('click', () => switchAdminTab(key));
}

/**
 * Mengisi semua field input admin dengan data siteData saat ini.
 * Dipanggil saat panel admin dibuka atau setelah reset data.
 */
function populateAdminFields() {
  renderAdminPhotosList();
  renderAdminSongsList();
  renderAdminVideosList();
  document.getElementById('edit-hero-subtitle').value = siteData.hero_subtitle;
  document.getElementById('edit-about-text').value = siteData.about_text;
  document.getElementById('edit-about-special-list').value = siteData.about_special_list.join('\n');
  document.getElementById('edit-surat-body').value = siteData.surat_body;
  document.getElementById('edit-quote-text').value = siteData.quote_text;
  document.getElementById('settings-anniv-date').value = siteData.anniversary_date;
  document.getElementById('settings-nickname').value = siteData.nickname;
  document.getElementById('settings-password').value = siteData.password;
  document.getElementById('edit-card-greeting').value = siteData.card_greeting || '— Haaiii 😊';
  document.getElementById('edit-card-desc').value = siteData.card_desc || 'Ada apa nihh\nyukk dibukaa yaa 🤗';
}

/**
 * Merender daftar foto di panel admin dengan opsi pindah urutan & hapus.
 */
function renderAdminPhotosList() {
  const container = document.getElementById('admin-photos-list');
  container.innerHTML = '';
  siteData.gallery_photos.forEach((photo, i) => {
    const item = document.createElement('div');
    item.className = 'flex items-center gap-4 bg-zinc-900 p-3 rounded-lg border border-white/5';
    item.innerHTML = `
      <img src="${photo.url}" class="w-12 h-12 object-cover rounded shadow">
      <div class="flex-1 min-w-0">
        <p class="text-xs text-white/40 truncate font-mono">${photo.url}</p>
        <p class="text-sm text-white font-medium truncate mt-0.5">${photo.caption}</p>
      </div>
      <div class="flex gap-2">
        <button onclick="movePhoto(${i}, 'up')" class="w-8 h-8 rounded bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center cursor-pointer text-xs"><i class="fa-solid fa-arrow-up"></i></button>
        <button onclick="movePhoto(${i}, 'down')" class="w-8 h-8 rounded bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center cursor-pointer text-xs"><i class="fa-solid fa-arrow-down"></i></button>
        <button onclick="deletePhoto(${i})" class="w-8 h-8 rounded bg-red-950/40 border border-red-900/30 hover:bg-red-900/40 text-red-400 flex items-center justify-center cursor-pointer text-xs"><i class="fa-solid fa-trash"></i></button>
      </div>
    `;
    container.appendChild(item);
  });
}

/* Event: pratinjau file foto sebelum upload */
document.getElementById('upload-photo-file').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  document.getElementById('upload-filename-label').textContent = file.name;
  const reader = new FileReader();
  reader.onload = (evt) => {
    const prevWrap = document.getElementById('upload-preview-wrap');
    const prevImg = document.getElementById('upload-preview-img');
    prevImg.src = evt.target.result;
    prevWrap.classList.remove('hidden');
  };
  reader.readAsDataURL(file);
});

/* Event: upload foto ke Firebase Storage */
document.getElementById('upload-photo-btn').addEventListener('click', async () => {
  const fileInput = document.getElementById('upload-photo-file');
  const captionInput = document.getElementById('upload-photo-caption');
  const file = fileInput.files[0];
  const caption = captionInput.value.trim();

  if (!file) { alert("Pilih file foto dulu ya!"); return; }
  if (!caption) { alert("Isi caption/keterangan foto dulu!"); return; }
  if (!window.__fb) { alert("Firebase belum dikonfigurasi! Isi firebase-config.js dulu."); return; }

  const btn = document.getElementById('upload-photo-btn');
  const progressWrap = document.getElementById('upload-progress-wrap');
  const progressBar = document.getElementById('upload-progress-bar');
  const progressPct = document.getElementById('upload-progress-pct');
  const statusLabel = document.getElementById('upload-status-label');

  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Mengupload...';
  progressWrap.classList.remove('hidden');

  try {
    const downloadURL = await uploadPhotoToStorage(file, (pct) => {
      progressBar.style.width = pct.toFixed(0) + '%';
      progressPct.textContent = pct.toFixed(0) + '%';
      statusLabel.textContent = pct < 100 ? 'Mengupload foto ke Firebase Storage...' : 'Menyimpan ke database...';
    });
    siteData.gallery_photos.push({ url: downloadURL, caption });
    await saveSiteData();
    renderAdminPhotosList();
    applyDataToDOM();
    // Reset form setelah berhasil
    fileInput.value = '';
    captionInput.value = '';
    document.getElementById('upload-filename-label').textContent = 'Belum ada file dipilih...';
    document.getElementById('upload-preview-wrap').classList.add('hidden');
    progressWrap.classList.add('hidden');
    progressBar.style.width = '0%';
    alert("✅ Foto berhasil diupload dan ditambahkan ke galeri!");
  } catch (err) {
    alert("❌ Upload gagal: " + err.message);
    progressWrap.classList.add('hidden');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Upload & Tambahkan ke Galeri';
  }
});

/* Event: tambah foto via URL */
document.getElementById('add-photo-btn').addEventListener('click', async () => {
  const url = document.getElementById('add-photo-url').value.trim();
  const caption = document.getElementById('add-photo-caption').value.trim();
  if (!url || !caption) return;
  siteData.gallery_photos.push({ url, caption });
  await saveSiteData();
  renderAdminPhotosList();
  applyDataToDOM();
  document.getElementById('add-photo-url').value = '';
  document.getElementById('add-photo-caption').value = '';
});

/**
 * Memindahkan foto ke atas/bawah dalam urutan galeri.
 * @param {number} index - Indeks foto saat ini
 * @param {string} direction - 'up' atau 'down'
 */
window.movePhoto = async function (index, direction) {
  if (direction === 'up' && index > 0) {
    const temp = siteData.gallery_photos[index];
    siteData.gallery_photos[index] = siteData.gallery_photos[index - 1];
    siteData.gallery_photos[index - 1] = temp;
  } else if (direction === 'down' && index < siteData.gallery_photos.length - 1) {
    const temp = siteData.gallery_photos[index];
    siteData.gallery_photos[index] = siteData.gallery_photos[index + 1];
    siteData.gallery_photos[index + 1] = temp;
  }
  await saveSiteData();
  renderAdminPhotosList();
  applyDataToDOM();
};

/**
 * Menghapus foto berdasarkan indeks.
 * @param {number} index - Indeks foto di gallery_photos
 */
window.deletePhoto = async function (index) {
  siteData.gallery_photos.splice(index, 1);
  await saveSiteData();
  renderAdminPhotosList();
  applyDataToDOM();
};

/**
 * Merender daftar lagu di panel admin dengan opsi pindah urutan & hapus.
 */
function renderAdminSongsList() {
  const container = document.getElementById('admin-songs-list');
  container.innerHTML = '';
  siteData.playlist.forEach((track, i) => {
    const item = document.createElement('div');
    item.className = 'flex items-center gap-4 bg-zinc-900 p-3 rounded-lg border border-white/5';
    item.innerHTML = `
      <div class="flex-1 min-w-0 text-left">
        <p class="text-sm font-semibold text-white truncate">${track.title} <span class="text-xs font-normal text-white/50">oleh ${track.artist}</span></p>
        <p class="text-xs font-mono text-white/30 truncate mt-0.5">ytId: ${track.ytId || track.url || '-'}</p>
      </div>
      <span class="text-xs text-white/40 font-mono">${track.duration}</span>
      <div class="flex gap-2">
        <button onclick="moveSong(${i}, 'up')" class="w-8 h-8 rounded bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center cursor-pointer text-xs"><i class="fa-solid fa-arrow-up"></i></button>
        <button onclick="moveSong(${i}, 'down')" class="w-8 h-8 rounded bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center cursor-pointer text-xs"><i class="fa-solid fa-arrow-down"></i></button>
        <button onclick="deleteSong(${i})" class="w-8 h-8 rounded bg-red-950/40 border border-red-900/30 hover:bg-red-900/40 text-red-400 flex items-center justify-center cursor-pointer text-xs"><i class="fa-solid fa-trash"></i></button>
      </div>
    `;
    container.appendChild(item);
  });
}

/**
 * Mengekstrak YouTube Video ID dari berbagai format URL atau ID langsung.
 * Mendukung: ID 11 karakter, youtu.be, youtube.com/watch, /embed/, /shorts/
 * @param {string} input - URL atau ID YouTube
 * @returns {string} YouTube Video ID (11 karakter)
 */
function extractYtId(input) {
  if (!input) return '';
  // Sudah berupa ID 11 karakter
  if (/^[A-Za-z0-9_-]{11}$/.test(input.trim())) return input.trim();
  // Ekstrak dari URL
  const match = input.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return match ? match[1] : input.trim();
}

/* Event: tambah video baru */
document.getElementById('add-video-btn').addEventListener('click', async function () {
  var title = document.getElementById('add-video-title').value.trim();
  var rawUrl = document.getElementById('add-video-ytid').value.trim();
  var caption = document.getElementById('add-video-caption').value.trim();
  if (!title || !rawUrl) { alert('Judul dan URL/ID video wajib diisi!'); return; }

  var videoEntry = { title: title, caption: caption };
  var ytId = extractYtId(rawUrl);
  // Simpan sebagai ytId jika format valid, jika tidak simpan sebagai url
  if (ytId && (/^[A-Za-z0-9_-]{11}$/.test(ytId) || /youtu/.test(rawUrl))) {
    videoEntry.ytId = ytId;
  } else {
    videoEntry.url = rawUrl;
  }

  if (!siteData.videos) siteData.videos = [];
  siteData.videos.push(videoEntry);
  await saveSiteData();
  renderAdminVideosList();
  renderVideos();
  document.getElementById('add-video-title').value = '';
  document.getElementById('add-video-ytid').value = '';
  document.getElementById('add-video-caption').value = '';
});

/* Event: tambah lagu baru ke playlist */
document.getElementById('add-song-btn').addEventListener('click', async () => {
  const title = document.getElementById('add-song-title').value.trim();
  const artist = document.getElementById('add-song-artist').value.trim();
  const rawInput = document.getElementById('add-song-url').value.trim();
  const duration = document.getElementById('add-song-duration').value.trim();
  if (!title || !artist || !rawInput) return;

  const ytId = extractYtId(rawInput);
  if (!ytId) { alert("Masukkan YouTube Video ID atau URL YouTube yang valid!"); return; }

  siteData.playlist.push({ title, artist, ytId, duration: duration || "3:00" });
  await saveSiteData();
  renderAdminSongsList();
  renderPlaylist();
  document.getElementById('add-song-title').value = '';
  document.getElementById('add-song-artist').value = '';
  document.getElementById('add-song-url').value = '';
  document.getElementById('add-song-duration').value = '';
});

/**
 * Memindahkan lagu ke atas/bawah dalam playlist.
 * @param {number} index - Indeks lagu saat ini
 * @param {string} direction - 'up' atau 'down'
 */
window.moveSong = async function (index, direction) {
  if (direction === 'up' && index > 0) {
    const temp = siteData.playlist[index];
    siteData.playlist[index] = siteData.playlist[index - 1];
    siteData.playlist[index - 1] = temp;
  } else if (direction === 'down' && index < siteData.playlist.length - 1) {
    const temp = siteData.playlist[index];
    siteData.playlist[index] = siteData.playlist[index + 1];
    siteData.playlist[index + 1] = temp;
  }
  await saveSiteData();
  renderAdminSongsList();
  renderPlaylist();
};

/**
 * Menghapus lagu berdasarkan indeks.
 * @param {number} index - Indeks lagu di playlist
 */
window.deleteSong = async function (index) {
  siteData.playlist.splice(index, 1);
  await saveSiteData();
  renderAdminSongsList();
  renderPlaylist();
};

/* Event: simpan semua perubahan teks */
document.getElementById('save-texts-btn').addEventListener('click', async () => {
  siteData.hero_subtitle = document.getElementById('edit-hero-subtitle').value.trim();
  siteData.about_text = document.getElementById('edit-about-text').value.trim();
  const specListStr = document.getElementById('edit-about-special-list').value.trim();
  siteData.about_special_list = specListStr.split('\n').map(item => item.trim()).filter(item => item.length > 0);
  siteData.surat_body = document.getElementById('edit-surat-body').value.trim();
  siteData.quote_text = document.getElementById('edit-quote-text').value.trim();
  siteData.card_greeting = document.getElementById('edit-card-greeting').value.trim() || '— Haaiii 😊';
  siteData.card_desc = document.getElementById('edit-card-desc').value.trim() || 'Ada apa nihh\nyukk dibukaa yaa 🤗';
  await saveSiteData();
  applyDataToDOM();
  alert("✅ Semua teks berhasil diperbarui dan tersinkron!");
});

/* Event: simpan pengaturan (tanggal, nickname, password) */
document.getElementById('save-settings-btn').addEventListener('click', async () => {
  siteData.anniversary_date = document.getElementById('settings-anniv-date').value;
  siteData.nickname = document.getElementById('settings-nickname').value.trim();
  siteData.password = document.getElementById('settings-password').value.trim() || "wiwil2024";
  await saveSiteData();
  applyDataToDOM();
  updateCountdownTimer();
  alert("✅ Pengaturan berhasil diperbarui dan tersinkron ke Firebase!");
});

/* Event: reset semua data ke default */
document.getElementById('reset-data-btn').addEventListener('click', async () => {
  if (confirm("Apakah Anda yakin ingin menyetel ulang semua konten kembali ke awal default Wiwil?")) {
    siteData = JSON.parse(JSON.stringify(defaultData));
    await saveSiteData();
    applyDataToDOM();
    populateAdminFields();
    alert("✅ Semua konten berhasil di-reset kembali!");
  }
});

/* Event: ekspor data ke file JSON */
document.getElementById('export-json-btn').addEventListener('click', () => {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(siteData, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `wiwil_romantic_site_${siteData.nickname || 'data'}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
});

/* Event: impor data dari file JSON */
document.getElementById('import-json-file').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async function (evt) {
    try {
      const parsed = JSON.parse(evt.target.result);
      // Validasi bahwa file JSON memiliki key yang diperlukan
      if (parsed.password && parsed.anniversary_date && parsed.playlist) {
        siteData = parsed;
        await saveSiteData();
        applyDataToDOM();
        populateAdminFields();
        alert("✅ Konfigurasi data JSON berhasil diimpor dan tersinkron ke Firebase!");
      } else {
        alert("Maaf, berkas JSON tidak memiliki format kompatibel.");
      }
    } catch (err) {
      alert("Gagal membaca berkas JSON.");
    }
  };
  reader.readAsText(file);
});

/* ---------------------------------------------------------------
   16. ANIMASI BUKET BUNGA (Canvas 3D Physics)
--------------------------------------------------------------- */

/**
 * Menginisialisasi efek fisika 3D pada buket bunga di section About.
 * Mendukung: hover mouse (tilt), gyroscope, sentuhan, dan goyang HP.
 * Partikel kelopak muncul saat diklik/disentuh.
 */
function initBouquetPhysics() {
  const container = document.getElementById('about-photo');
  const svg = document.getElementById('bouquet-svg');
  const canvas = document.getElementById('bouquet-canvas');
  const gyroBadge = document.getElementById('gyro-badge');
  if (!container || !svg) return;

  // Variabel fisika tilt 3D
  let targetRotX = 0, targetRotY = 0;
  let currentRotX = 0, currentRotY = 0;
  let velX = 0, velY = 0;
  const SPRING = 0.055;   // kekuatan pegas (responsivitas)
  const DAMPING = 0.72;   // redaman (perlambatan)
  const MAX_TILT = 22;    // sudut tilt maksimum (derajat)
  let isHovering = false;
  let isTouching = false;
  let gyroActive = false;
  let shakeActive = false;

  // Inisialisasi canvas partikel
  const ctx = canvas ? canvas.getContext('2d') : null;
  let particles = [];

  /** Menyesuaikan ukuran canvas dengan kontainer */
  function resizeCanvas() {
    if (!canvas) return;
    canvas.width = container.offsetWidth;
    canvas.height = container.offsetHeight;
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  // Warna partikel kelopak
  const PETAL_COLORS = ['#d4a853', '#ff8898', '#ffb0c8', '#f0c040', '#e0a0c0', '#ffd8e8', '#c8a0e0'];

  /**
   * Membuat partikel kelopak/bintang dari suatu titik.
   * @param {number} x - Titik awal X
   * @param {number} y - Titik awal Y
   * @param {number} count - Jumlah partikel
   */
  function spawnParticle(x, y, count = 10) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 4.5 + 1.2;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.5, // ke atas sedikit
        life: 1.0, maxLife: 1.0,
        size: Math.random() * 5 + 2,
        color: PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)],
        isPetal: Math.random() > 0.4,   // 60% kelopak, 40% bintang
        rot: Math.random() * Math.PI * 2,
        rotV: (Math.random() - 0.5) * 0.15,
        gravity: 0.08 + Math.random() * 0.05
      });
    }
  }

  /** Menspawn partikel di tengah canvas saat HP digoyangkan */
  function spawnShakeParticles() {
    const cx = container.offsetWidth / 2;
    const cy = container.offsetHeight * 0.4;
    spawnParticle(cx, cy, 22);
    spawnParticle(cx - 60, cy + 20, 10);
    spawnParticle(cx + 60, cy + 20, 10);
  }

  /**
   * Menggambar semua partikel aktif ke canvas.
   * Partikel kelopak digambar sebagai elips, sisanya sebagai lingkaran radial.
   */
  function drawParticles() {
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles = particles.filter(p => p.life > 0);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity; // gravitasi
      p.vx *= 0.97;      // hambatan udara horizontal
      p.life -= 0.022;   // pengurangan life setiap frame
      p.rot += p.rotV;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      if (p.isPetal) {
        ctx.rotate(p.rot);
        const s = p.size;
        ctx.beginPath();
        ctx.ellipse(0, -s * 0.8, s * 0.55, s, 0, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        // Kilap putih kecil di kelopak
        ctx.globalAlpha = Math.max(0, p.life) * 0.4;
        ctx.beginPath();
        ctx.ellipse(-s * 0.15, -s * 1.1, s * 0.2, s * 0.35, -0.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fill();
      } else {
        // Partikel bintang/kilap
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size);
        grad.addColorStop(0, p.color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /* Event: tilt berdasarkan posisi mouse */
  container.addEventListener('mouseenter', () => { isHovering = true; });
  container.addEventListener('mouseleave', () => {
    isHovering = false;
    targetRotX = 0;
    targetRotY = 0;
  });
  container.addEventListener('mousemove', (e) => {
    if (!isHovering) return;
    const rect = container.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    targetRotY = ((e.clientX - rect.left - cx) / cx) * MAX_TILT;
    targetRotX = -((e.clientY - rect.top - cy) / cy) * MAX_TILT * 0.7;
  });

  /* Event: klik desktop untuk spawn partikel */
  container.addEventListener('click', (e) => {
    const rect = container.getBoundingClientRect();
    spawnParticle(e.clientX - rect.left, e.clientY - rect.top, 14);
  });

  /* Event: sentuhan untuk tilt dan spawn partikel */
  let touchStartX = 0, touchStartY = 0;
  container.addEventListener('touchstart', (e) => {
    isTouching = true;
    const t = e.touches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    const rect = container.getBoundingClientRect();
    spawnParticle(t.clientX - rect.left, t.clientY - rect.top, 12);
  }, { passive: true });
  container.addEventListener('touchmove', (e) => {
    if (!isTouching) return;
    const t = e.touches[0];
    const rect = container.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    targetRotY = ((t.clientX - rect.left - cx) / cx) * MAX_TILT * 1.1;
    targetRotX = -((t.clientY - rect.top - cy) / cy) * MAX_TILT * 0.8;
  }, { passive: true });
  container.addEventListener('touchend', () => {
    isTouching = false;
    targetRotX = 0;
    targetRotY = 0;
  });

  /** Mengaktifkan gyroscope dan menampilkan badge notifikasi */
  function enableGyro() {
    gyroActive = true;
    if (gyroBadge) {
      gyroBadge.style.opacity = '1';
      setTimeout(() => { if (gyroBadge) gyroBadge.style.opacity = '0'; }, 3000);
    }
  }

  // Minta izin DeviceOrientation di iOS 13+
  if (typeof DeviceOrientationEvent !== 'undefined') {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      document.addEventListener('touchstart', function requestOnce() {
        DeviceOrientationEvent.requestPermission()
          .then(r => { if (r === 'granted') enableGyro(); })
          .catch(() => { });
        document.removeEventListener('touchstart', requestOnce);
      }, { once: true });
    } else {
      enableGyro(); // Android: langsung aktif tanpa izin
    }
  }

  let baseGamma = null, baseBeta = null;
  /* Event: tilt berdasarkan orientasi perangkat (gyroscope) */
  window.addEventListener('deviceorientation', (e) => {
    if (!gyroActive || isTouching || isHovering) return;
    // Kalibrasi posisi awal gyroscope
    if (baseGamma === null) { baseGamma = e.gamma; baseBeta = e.beta; return; }
    const gamma = Math.min(Math.max((e.gamma || 0) - baseGamma, -45), 45);
    const beta = Math.min(Math.max(((e.beta || 0) - baseBeta), -35), 35);
    targetRotY = (gamma / 45) * MAX_TILT;
    targetRotX = -(beta / 35) * (MAX_TILT * 0.65);
  });

  /* Deteksi goyangan HP (shake detection) */
  let lastAccMag = 0;
  let shakeTimeout = null;
  window.addEventListener('devicemotion', (e) => {
    const acc = e.accelerationIncludingGravity;
    if (!acc) return;
    const mag = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
    const delta = Math.abs(mag - lastAccMag);
    lastAccMag = mag;
    if (delta > 14 && !shakeActive) {
      shakeActive = true;
      // Efek goyangan: tilt acak + partikel
      velX += (Math.random() - 0.5) * 8;
      velY += (Math.random() - 0.5) * 8;
      targetRotX += (Math.random() - 0.5) * 12;
      targetRotY += (Math.random() - 0.5) * 12;
      spawnShakeParticles();
      clearTimeout(shakeTimeout);
      shakeTimeout = setTimeout(() => {
        shakeActive = false;
        targetRotX = 0;
        targetRotY = 0;
      }, 700);
    }
  });

  /* Variabel untuk efek mengayun idle */
  let idleTime = 0;
  let lastInteraction = Date.now();

  /** Menghitung waktu idle sejak interaksi terakhir */
  function checkIdleSway() {
    const now = Date.now();
    if (!isHovering && !isTouching) {
      idleTime = now - lastInteraction;
    } else {
      lastInteraction = now;
      idleTime = 0;
    }
  }

  const cachedSparkles = svg.querySelectorAll('.ambient-sparkles circle, .ambient-sparkles g');

  /**
   * Loop fisika utama: hitung spring physics, update transform SVG,
   * animasi sparkle, dan render partikel canvas.
   */
  function physicsLoop() {
    checkIdleSway();

    if (idleTime > 2000 && !gyroActive) {
      // Efek ayunan idle saat tidak ada interaksi 2 detik
      const t = Date.now() / 1000;
      const swayX = Math.sin(t * 0.6) * 3.5;
      const swayY = Math.sin(t * 0.38 + 1.2) * 1.8;
      velX += (swayX - currentRotX) * 0.012;
      velY += (swayY - currentRotY) * 0.012;
    } else {
      // Spring toward target
      velX += (targetRotX - currentRotX) * SPRING;
      velY += (targetRotY - currentRotY) * SPRING;
    }

    // Terapkan damping dan update posisi
    velX *= DAMPING;
    velY *= DAMPING;
    currentRotX += velX;
    currentRotY += velY;

    // Batasi sudut maksimum
    currentRotX = Math.max(-MAX_TILT * 1.3, Math.min(MAX_TILT * 1.3, currentRotX));
    currentRotY = Math.max(-MAX_TILT * 1.3, Math.min(MAX_TILT * 1.3, currentRotY));

    // Scale up saat hover
    const targetScale = (isHovering || isTouching) ? 1.04 : 1.0;
    let currentScale = parseFloat(svg.getAttribute('data-scale') || '1.0');
    currentScale += (targetScale - currentScale) * 0.1;
    svg.setAttribute('data-scale', currentScale);

    // Terapkan transform 3D perspective ke SVG
    svg.style.transform = `perspective(900px) rotateX(${currentRotX}deg) rotateY(${currentRotY}deg) scale(${currentScale})`;

    // Animasi sparkle berkedip
    const t2 = Date.now() / 1000;
    cachedSparkles.forEach((s, i) => {
      const pulse = 0.4 + Math.abs(Math.sin(t2 * (0.9 + i * 0.22) + i)) * 0.6;
      s.style.opacity = pulse;
    });

    drawParticles();
    requestAnimationFrame(physicsLoop);
  }

  /* Throttle physics loop ke ~30fps untuk efisiensi */
  var _lastPhysicsFrame = 0;
  function _physicsThrottle(ts) {
    if (ts - _lastPhysicsFrame >= 33) {
      _lastPhysicsFrame = ts;
      physicsLoop();
    }
    requestAnimationFrame(_physicsThrottle);
  }
  requestAnimationFrame(_physicsThrottle);
}

/* ---------------------------------------------------------------
   17. BINTANG HERO (Canvas Twinkle)
--------------------------------------------------------------- */

/**
 * Menginisialisasi animasi bintang berkelip di background hero section.
 * Menggunakan canvas 2D dengan kerapatan bintang berbeda di mobile vs desktop.
 */
function initHeroStars() {
  const canvas = document.getElementById('hero-stars-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let stars = [];
  let W, H;

  /** Menyesuaikan ukuran canvas dengan kontainer */
  function resize() {
    W = canvas.width = canvas.offsetWidth;
    H = canvas.height = canvas.offsetHeight;
    spawnStars();
  }

  /** Membuat array bintang baru dengan properti acak */
  function spawnStars() {
    stars = [];
    const isMobile = window.innerWidth < 768;
    const density = isMobile ? 12000 : 8000; // piksel per bintang
    const count = Math.floor((W * H) / density);
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: Math.random() * 1.5 + 0.3,           // radius
        alpha: Math.random() * 0.6 + 0.1,         // kecerahan dasar
        speed: Math.random() * 0.3 + 0.05,        // kecepatan berkedip
        phase: Math.random() * Math.PI * 2,        // fase awal
        gold: Math.random() < 0.15                 // 15% bintang berwarna emas
      });
    }
  }

  var _lastStarFrame = 0;
  /**
   * Menggambar bintang dengan efek twinkle sinusoidal.
   * @param {number} ts - Timestamp dari requestAnimationFrame
   */
  function drawStars(ts) {
    if (ts - _lastStarFrame < 33) { requestAnimationFrame(drawStars); return; }
    _lastStarFrame = ts;
    const t = ts / 1000;
    ctx.clearRect(0, 0, W, H);
    stars.forEach(s => {
      // Efek berkedip menggunakan gelombang sinus
      const twinkle = s.alpha * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = s.gold
        ? `rgba(212,168,83,${twinkle})`
        : `rgba(255,255,255,${twinkle})`;
      ctx.fill();
    });
    requestAnimationFrame(drawStars);
  }

  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(drawStars);
}

/* ---------------------------------------------------------------
   18. HATI MENGAMBANG HERO
--------------------------------------------------------------- */

/**
 * Menginisialisasi animasi hati ♥ yang mengambang naik di hero section.
 * Jumlah hati dibatasi dan ukuran/warna bervariasi secara acak.
 */
function initHeroHearts() {
  const container = document.getElementById('hero-hearts');
  if (!container) return;
  const isMobile = window.innerWidth < 768 || ('ontouchstart' in window);
  const MAX_HEARTS = isMobile ? 8 : 15;
  let heartCount = 0;

  /** Membuat satu hati baru dan menambahkannya ke container */
  function spawnHeart() {
    if (heartCount >= MAX_HEARTS) return;
    heartCount++;
    const heart = document.createElement('div');
    const size = Math.random() * 12 + 6;
    const left = Math.random() * 100;
    const duration = Math.random() * 4 + 3;
    const delay = Math.random() * 2;
    const colors = ['rgba(212,168,83,', 'rgba(255,160,180,', 'rgba(255,255,255,'];
    const color = colors[Math.floor(Math.random() * colors.length)];
    const opacity = Math.random() * 0.3 + 0.1;
    heart.innerHTML = '♥';
    heart.style.cssText = `
      position:absolute;
      bottom:10%;
      left:${left}%;
      font-size:${size}px;
      color:${color}${opacity});
      pointer-events:none;
      animation:heroHeartFloat ${duration}s ease-out ${delay}s forwards;
      user-select:none;
    `;
    container.appendChild(heart);
    // Hapus hati setelah animasi selesai dan kurangi hitungan
    setTimeout(() => {
      heart.remove();
      heartCount--;
    }, (duration + delay) * 1000);
  }

  // Interval spawn hati baru
  const spawnInterval = isMobile ? 2500 : 1200;
  setInterval(spawnHeart, spawnInterval);

  // Spawn awal beberapa hati sekaligus
  const initialCount = isMobile ? 2 : 5;
  for (let i = 0; i < initialCount; i++) setTimeout(spawnHeart, i * 400);
}

/* ---------------------------------------------------------------
   19. COUNTDOWN HERO (Opsional)
--------------------------------------------------------------- */

/**
 * Menginisialisasi countdown timer di hero section (jika ada elemennya).
 * Update setiap detik untuk menampilkan hari, jam, menit, detik.
 */
function startHeroCountdown() {
  const dEl = document.getElementById('hero-days');
  const hEl = document.getElementById('hero-hours');
  const mEl = document.getElementById('hero-mins');
  const sEl = document.getElementById('hero-secs');
  if (!dEl) return; // Elemen opsional, skip jika tidak ada

  function tick() {
    const annivStr = siteData.anniversary_date || "2024-01-01";
    const start = new Date(annivStr + "T00:00:00");
    const now = new Date();
    let diff = Math.max(0, now - start);
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    const secs = Math.floor((diff % 60000) / 1000);
    dEl.textContent = days.toLocaleString();
    hEl.textContent = String(hours).padStart(2, '0');
    mEl.textContent = String(mins).padStart(2, '0');
    sEl.textContent = String(secs).padStart(2, '0');
  }
  tick();
  setInterval(tick, 1000);
}