(() => {
  const SPEED = window.__speed || 1, DUR = window.__dur || 60;
  window.YT = { PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 }, Player: class {
    constructor(id, o) { this.o = o; this.t = 0; this.st = -1; this.vol = 100; this.muted = false; document.getElementById(id).innerHTML = '<div id="fakevideo" style="background:#235;width:100%;height:100%"></div>';
      setInterval(() => { if (this.st === 1) { this.t += 0.1 * SPEED; if (this.t >= DUR) { this.t = DUR; this.set(0); } } }, 100);
      setTimeout(() => o.events.onReady(), 50); window.__fake = this; }
    set(s) { this.st = s; this.o.events.onStateChange({ data: s }); }
    loadVideoById(a) { this.vid = a.videoId; this.t = a.startSeconds || 0; this.set(3); if (window.__err) setTimeout(() => this.o.events.onError({ data: window.__err }), 200); else setTimeout(() => this.set(1), 300); }
    cueVideoById(a) { this.vid = a.videoId; this.t = a.startSeconds || 0; (window.__calls = window.__calls || []).push('cue'); this.set(5); if (window.__autoplayAfterCue) setTimeout(() => this.set(1), 500); }
    getCurrentTime() { return this.t; } getDuration() { return DUR; } seekTo(t) { this.t = t; }
    pauseVideo() { (window.__calls = window.__calls || []).push('pause'); this.set(2); } playVideo() { window.__playAt = Date.now(); (window.__calls = window.__calls || []).push('play'); this.set(1); } stopVideo() { this.st = 5; }
    loadModule(m) { (window.__calls = window.__calls || []).push('load:' + m); } unloadModule(m) { (window.__calls = window.__calls || []).push('unload:' + m); }
    setOption(a, b, c) { (window.__calls = window.__calls || []).push('opt:' + b + ':' + JSON.stringify(c)); } getOption(a, b) { return b === 'tracklist' ? [{ languageCode: 'en', displayName: 'English' }, { languageCode: 'fr', displayName: 'French' }] : { languageCode: 'en' }; }
    getVolume() { return this.vol; }
    setPlaybackRate(r) { (window.__calls = window.__calls || []).push('rate:' + r); }
    mute() { this.muted = true; } unMute() { this.muted = false; } isMuted() { return this.muted; } setVolume(v) { this.vol = v; }
  } };
  setTimeout(() => window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(), 20);
})();
