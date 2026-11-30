// Google TV / remote-control support and the "light effects" switch. Settings live on this device.
import { S } from './store.js';

export function isTv() {
  const d = S.mem.device || {};
  if (d.tv === 'on') return true;
  if (d.tv === 'off') return false;
  return /Android TV|GoogleTV|Google TV|SmartTV|CrKey|AFTT|AFTM|BRAVIA|XGIMI/i.test(navigator.userAgent) || /[?&]tv=1/.test(location.search);
}

// Flags on <html> that the stylesheet reacts to.
export function applyDeviceMode() {
  const r = document.documentElement, d = S.mem.device || {}, tv = isTv();
  const flag = (name, on) => (on ? (r.dataset[name] = '1') : delete r.dataset[name]);
  flag('tv', tv);
  flag('lite', d.lite === 'on' || (d.lite !== 'off' && tv));
  flag('hidelock', tv && d.hideLockOnTv !== false);
}
