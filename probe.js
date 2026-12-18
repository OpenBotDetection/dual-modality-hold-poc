// Standalone DevTools Console Probe — Dual-Modality Input Hold Duration Auditor
// Pure read-only W3C DOM Event listeners; zero external requests.
// Usage: paste into DevTools Console, interact with the page (click + type),
// then call window.__holdProbe() to inspect metrics, or window.__holdProbeStop() to detach.
(function installDualModalityHoldProbe() {
  'use strict';

  if (typeof window.__holdProbeStop === 'function') {
    window.__holdProbeStop();
  }

  const MOD_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta']);
  const st = {
    mouseHolds: [],
    keyHolds: [],
    keyIkis: [],
    clickDrifts: [],
    wheelEvents: [],
    keyRepeatExcluded: 0,
    _mdTs: null,
    _pd: null,
    _kdStart: Object.create(null),
    _lastKd: null,
    _lastWheelTs: 0,
  };

  const onMouseDown = (e) => { st._mdTs = e.timeStamp; };
  const onMouseUp = (e) => {
    if (typeof st._mdTs === 'number') {
      const hold = +(e.timeStamp - st._mdTs).toFixed(3);
      if (hold >= 0 && hold < 5000) st.mouseHolds.push(hold);
    }
    st._mdTs = null;
  };
  const onPointerDown = (e) => { st._pd = { x: e.clientX, y: e.clientY }; };
  const onPointerUp = (e) => {
    if (st._pd) {
      const distPx = +Math.hypot(e.clientX - st._pd.x, e.clientY - st._pd.y).toFixed(2);
      st.clickDrifts.push(distPx);
    }
    st._pd = null;
  };
  const onKeyDown = (e) => {
    if (e.repeat) { st.keyRepeatExcluded++; return; }
    if (MOD_KEYS.has(e.key)) return;
    const kId = e.code || e.key;
    st._kdStart[kId] = e.timeStamp;
    if (st._lastKd && st._lastKd.kId !== kId) {
      const iki = +(e.timeStamp - st._lastKd.t).toFixed(3);
      if (iki > 0 && iki < 2000) st.keyIkis.push(iki);
    }
    st._lastKd = { kId, t: e.timeStamp };
  };
  const onKeyUp = (e) => {
    if (MOD_KEYS.has(e.key)) return;
    const kId = e.code || e.key;
    const t0 = st._kdStart[kId];
    if (typeof t0 === 'number') {
      const hold = +(e.timeStamp - t0).toFixed(3);
      if (hold >= 0 && hold < 5000) st.keyHolds.push(hold);
    }
    delete st._kdStart[kId];
  };
  const onWheel = (e) => {
    const dt = st._lastWheelTs > 0 ? +(e.timeStamp - st._lastWheelTs).toFixed(1) : null;
    st._lastWheelTs = e.timeStamp;
    st.wheelEvents.push({ dt, dy: +e.deltaY.toFixed(2) });
  };

  window.addEventListener('mousedown', onMouseDown, { capture: true, passive: true });
  window.addEventListener('mouseup', onMouseUp, { capture: true, passive: true });
  window.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
  window.addEventListener('pointerup', onPointerUp, { capture: true, passive: true });
  window.addEventListener('keydown', onKeyDown, { capture: true });
  window.addEventListener('keyup', onKeyUp, { capture: true });
  window.addEventListener('wheel', onWheel, { capture: true, passive: true });

  function dist(arr) {
    if (!arr.length) return { n: 0 };
    const s = arr.slice().sort((a, b) => a - b);
    const n = s.length;
    const mean = s.reduce((a, b) => a + b, 0) / n;
    const std = Math.sqrt(s.reduce((a, v) => a + (v - mean) ** 2, 0) / n);
    const med = s[Math.floor(n / 2)];
    const near33 = s.filter((v) => v >= 31.5 && v <= 35.2).length;
    return {
      n,
      min: +s[0].toFixed(2),
      med: +med.toFixed(2),
      mean: +mean.toFixed(2),
      max: +s[n - 1].toFixed(2),
      std: +std.toFixed(2),
      near33Count: near33,
      near33Ratio: +(near33 / n).toFixed(3),
    };
  }

  function hasWheelDecel(evs) {
    for (let i = 2; i < evs.length; i++) {
      const a = Math.abs(evs[i - 2].dy), b = Math.abs(evs[i - 1].dy), c = Math.abs(evs[i].dy);
      if (a > b && b > c && c > 0 && c <= 5 && (evs[i].dt ?? 999) < 70) return true;
    }
    return false;
  }

  function evaluate(m, k, zeroDrift, discreteWheelNoTail) {
    const mN = m.n || 0, kN = k.n || 0;
    const mIs33 = mN >= 4 && m.med >= 30.5 && m.med <= 36.5 && m.std <= 3.5 && m.near33Ratio >= 0.65;
    const kIs33 = kN >= 6 && k.med >= 30.5 && k.med <= 36.5 && k.std <= 2.5 && k.near33Ratio >= 0.70;
    const dualFixedLow = mN >= 5 && kN >= 6 && m.med < 45 && k.med < 45 && m.std <= 2.2 && k.std <= 1.8 && Math.abs(m.med - k.med) <= 4.0;
    const ultraShortMouse = mN >= 4 && m.med < 12 && m.std <= 3.0;
    const ultraShortKey = kN >= 6 && k.med < 15 && k.std <= 3.0;

    const reasons = [];
    let verdict = 'INSUFFICIENT_DATA', confidence = 'NONE', score = 0;

    if (mIs33 && kIs33) {
      verdict = 'AUTOMATED_AGENT'; confidence = 'HIGH'; score = 92;
      reasons.push('DUAL_MODALITY_33MS_HOLD');
      if (zeroDrift !== null && zeroDrift >= 0.95) { score += 4; reasons.push('ZERO_DRIFT_CLICKS'); }
      if (discreteWheelNoTail) { score += 2; reasons.push('DISCRETE_WHEEL_NO_INERTIA'); }
    } else if (dualFixedLow) {
      verdict = 'AUTOMATED_AGENT'; confidence = 'HIGH'; score = 90;
      reasons.push('DUAL_MODALITY_FIXED_HOLD');
      if (zeroDrift !== null && zeroDrift >= 0.95) { score += 4; reasons.push('ZERO_DRIFT_CLICKS'); }
    } else if (ultraShortMouse || ultraShortKey) {
      verdict = 'AUTOMATED_AGENT'; confidence = 'HIGH'; score = 90;
      if (ultraShortMouse) reasons.push('ULTRA_SHORT_MOUSE_HOLD');
      if (ultraShortKey) reasons.push('ULTRA_SHORT_KEY_HOLD');
      if (zeroDrift !== null && zeroDrift >= 0.95) { score += 4; reasons.push('ZERO_DRIFT_CLICKS'); }
    } else if (
      (mN >= 5 && m.med >= 30.5 && m.med <= 36.5 && m.std <= 2.5 && m.near33Ratio >= 0.75) ||
      (kN >= 8 && k.med >= 30.5 && k.med <= 36.5 && k.std <= 2.0 && k.near33Ratio >= 0.80)
    ) {
      verdict = 'SUSPECT_AUTOMATION'; confidence = 'MEDIUM'; score = 72;
      reasons.push('SINGLE_MODALITY_33MS_HOLD');
      if (zeroDrift !== null && zeroDrift >= 0.95) { score += 6; reasons.push('ZERO_DRIFT_CLICKS'); }
    } else if (mN >= 4 && kN >= 6) {
      verdict = 'HUMAN'; confidence = 'HIGH'; score = 0;
      reasons.push('NATURAL_HOLD_VARIANCE');
    }

    return { detector: 'dual_modality_hold_v1', verdict, confidence, score: Math.min(100, score), reasons };
  }

  window.__holdProbe = function report() {
    const m = dist(st.mouseHolds);
    const k = dist(st.keyHolds);
    const iki = dist(st.keyIkis);
    const zeroDrift = st.clickDrifts.length
      ? +(st.clickDrifts.filter((d) => d === 0).length / st.clickDrifts.length).toFixed(3)
      : null;
    const discreteWheelNoTail = st.wheelEvents.length >= 1 && !hasWheelDecel(st.wheelEvents);
    const detection = evaluate(m, k, zeroDrift, discreteWheelNoTail);

    console.table([
      { Channel: 'Mouse Hold (md->mu)', N: m.n, MedianMs: m.med ?? '—', MeanSD: m.n ? `${m.mean} ± ${m.std}` : '—', Near33: m.n ? `${Math.round(m.near33Ratio * 100)}%` : '—' },
      { Channel: 'Key Hold (kd->ku)', N: k.n, MedianMs: k.med ?? '—', MeanSD: k.n ? `${k.mean} ± ${k.std}` : '—', Near33: k.n ? `${Math.round(k.near33Ratio * 100)}%` : '—' },
      { Channel: 'Key IKI (kd->kd)', N: iki.n, MedianMs: iki.med ?? '—', MeanSD: iki.n ? `${iki.mean} ± ${iki.std}` : '—', Near33: iki.n ? `${Math.round(iki.near33Ratio * 100)}%` : '—' },
    ]);
    const out = {
      detection,
      zeroDriftClickRatio: zeroDrift,
      discreteWheelNoTail,
      keyRepeatExcluded: st.keyRepeatExcluded,
      channels: { mouseHold: m, keyHold: k, keyIki: iki },
    };
    console.log('Dual-Modality Hold Report:', out);
    return out;
  };

  window.__holdProbeStop = function stop() {
    window.removeEventListener('mousedown', onMouseDown, { capture: true });
    window.removeEventListener('mouseup', onMouseUp, { capture: true });
    window.removeEventListener('pointerdown', onPointerDown, { capture: true });
    window.removeEventListener('pointerup', onPointerUp, { capture: true });
    window.removeEventListener('keydown', onKeyDown, { capture: true });
    window.removeEventListener('keyup', onKeyUp, { capture: true });
    window.removeEventListener('wheel', onWheel, { capture: true });
    delete window.__holdProbe;
    delete window.__holdProbeStop;
  };

  console.log('[dual-modality-hold-probe] Active. Click & type on the page, then run window.__holdProbe().');
})();
