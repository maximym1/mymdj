// Videos: click para play/pause y pausar otros
(() => {
  const videos = Array.from(document.querySelectorAll('#videoGrid video'));
  if (!videos.length) return;

  function pauseOthers(except){ videos.forEach(v => { if (v!==except && !v.paused) v.pause(); }); }

  videos.forEach(v => {
    v.controls = false;
    v.playsInline = true;
    v.setAttribute('playsinline','');
    v.preload = 'metadata';

    v.addEventListener('click', async () => {
      try {
        if (v.paused) {
          pauseOthers(v);
          await v.play();
        } else {
          v.pause();
        }
      } catch(_) {}
    });
  });
})();

// Música de fondo: botón play/pause robusto con fallback y watchdog
(() => {
  const btn   = document.getElementById('musicBtn');
  const icon  = btn?.querySelector('.icon');
  const audio = document.getElementById('bgMusic');
  if (!btn || !icon || !audio) return;

  // ---- helpers UI ----
  const PLAY  = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';
  const TARGET_VOL = 0.28;

  function setUI(on){ btn.classList.toggle('on',on); btn.classList.toggle('off',!on); icon.innerHTML = on?PAUSE:PLAY; }
  function hideNative(){ audio.removeAttribute('controls'); audio.style.display='none'; audio.style.width='0'; audio.style.height='0'; audio.style.visibility='hidden'; }
  function fade(to=0,ms=220){
    const from = audio.volume ?? 0, t0 = performance.now();
    const step = (t)=>{ const k = Math.min(1,(t-t0)/ms); audio.volume = from + (to-from)*k; if (k<1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  // ---- desbloqueo de contexto de audio (iOS/Safari/Chrome estrictos) ----
  let audioCtx;
  function unlockAudio(){
    try{
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    }catch(_){}
  }
  window.addEventListener('pointerdown', unlockAudio, { once:true, passive:true });

  // ---- watchdog: si el currentTime no avanza, te aviso ----
  let watchdogTimer = null;
  function startWatchdog(){
    stopWatchdog();
    const t0 = audio.currentTime;
    watchdogTimer = setTimeout(() => {
      const advanced = audio.currentTime > t0 + 0.05; // avanzó al menos un frame
      if (!advanced) {
        console.warn('[AUDIO] El tiempo no avanza. Verificá volumen del sistema / salida de audio / archivo.');
        alert(
          'Parece que la pista no está sonando.\n\n' +
          'Revisá esto:\n' +
          '• ¿Se escucha si abrís /audio/bg.mp3 directo en el navegador?\n' +
          '• ¿Volumen del sistema/salida Bluetooth?\n' +
          '• MP3 recomendado: 44.1 kHz, 128 kbps CBR, ~1–3 MB.'
        );
      }
    }, 2000);
  }
  function stopWatchdog(){ if (watchdogTimer) { clearTimeout(watchdogTimer); watchdogTimer=null; } }

  // ---- intentos de reproducción ----
  async function tryPlayUnmuted(){
    // intento “ideal”: con sonido desde el primer click
    audio.loop = true;
    audio.muted = false;
    audio.volume = TARGET_VOL;
    audio.load(); // asegura estado fresco
    await audio.play(); // si el navegador lo permite, ya suena
  }

  async function tryPlayMutedThenUnmute(){
    // fallback: arrancar muteado y desmutear con fade
    audio.loop = true;
    audio.muted = true;
    audio.volume = 0.001;
    audio.load();
    await audio.play();               // debería permitir por ser click del usuario
    setTimeout(() => {                // pequeño delay para evitar bloqueos
      audio.muted = false;
      fade(TARGET_VOL, 260);
    }, 140);
  }

  async function play(){
    hideNative();
    unlockAudio();

    // primero intento “con sonido”; si falla, voy por el fallback
    try{
      await tryPlayUnmuted();
    } catch (e1) {
      try{
        await tryPlayMutedThenUnmute();
      } catch (e2) {
        console.error('[AUDIO] No se pudo reproducir:', e1, e2);
        const src = audio.currentSrc || audio.src || '(sin src)';
        alert(
          'No se pudo iniciar la música.\n\n' +
          '• Ruta: ' + src + '\n' +
          '• Verificá que /audio/bg.mp3 exista (respeta mayúsculas/minúsculas)\n' +
          '• Formato: MP3 44.1 kHz, 128 kbps CBR (~1–3 MB)\n' +
          '• Probá abrir el MP3 directo en el navegador.'
        );
        setUI(false);
        return;
      }
    }

    // si llegamos acá, está “reproduciendo” → arrancamos watchdog
    startWatchdog();
    setUI(true);
  }

  function pause(){
    stopWatchdog();
    fade(0, 140);
    setTimeout(()=>{ try{ audio.pause(); }catch(_){ } setUI(false); }, 150);
  }

  // botón
  function onPress(e){ e.preventDefault(); e.stopPropagation(); if (audio.paused) play(); else pause(); }
  btn.addEventListener('pointerdown', onPress, { passive:false });
  btn.addEventListener('click',       onPress, { passive:false });

  // ducking con videos (baja la música cuando un video suena)
  const vids = Array.from(document.querySelectorAll('#videoGrid video'));
  function duck(){ const any = vids.some(v => !v.paused && !v.ended && v.readyState >= 2); if (!audio.paused) fade(any?0.08:TARGET_VOL,120); }
  vids.forEach(v => { v.addEventListener('play',duck); v.addEventListener('pause',duck); v.addEventListener('ended',duck); });

  // por si el usuario reanuda manualmente desde UI nativa (en algún navegador)
  audio.addEventListener('play', () => { setUI(true); startWatchdog(); });
  audio.addEventListener('pause', () => { setUI(false); stopWatchdog(); });

  setUI(false);
})();
