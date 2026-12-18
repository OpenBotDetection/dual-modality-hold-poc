# Dual-Modality Input Hold Duration PoC

Minimal single-file PoC ([`index.html`](index.html)) and DevTools Console probe ([`probe.js`](probe.js)) measuring sub-millisecond **press-to-release hold durations** across mouse (`mousedown → mouseup`) and keyboard (`keydown → keyup`, excluding `KeyboardEvent.repeat` and modifiers). Runs strictly locally in the browser (`connect-src 'none'`).

**Live Demo:** [https://openbotdetection.github.io/dual-modality-hold-poc/](https://openbotdetection.github.io/dual-modality-hold-poc/)

---

## Why Hold Duration?

- **OS-level desktop agents** drive the user's real browser, bypassing standard headless/WebDriver checks.
- **`mousemove` cadence** is coalesced by Chromium to display refresh multiples (`16.67` / `33.33 ms`), while **inter-keystroke intervals (IKI)** are easily slowed down by UI speed settings or prompting.
- **Discrete press-to-release holds** (`mousedown → mouseup`, `keydown → keyup`) are dispatched immediately without `rAF` coalescing and expose fixed synthetic press-hold-release timers.

---

## Empirical Summary (macOS, December 2026)

| Condition | Runs | Mouse Hold `md→mu` | Key Hold `kd→ku` | Key IKI `kd→kd` | Zero-Drift Clicks |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **OpenAI Skydive** *(Chrome & Safari, 2 Macs, all 3 UI speed tiers)* | 11 | `33.0–34.4 ms` *(SD `0.4–3.4`)* | `32.9–34.2 ms` *(SD `0.4–0.9`)* | `34.8–347.8 ms` | `100%` |
| **Skydive · "Act Slow Human" Prompt** | 1 | `34.0 ms` *(SD `0.87`)* | `33.4 ms` *(SD `0.94`)* | `548.9 ms` *(SD `213`)* | `100%` |
| **Real Human Baseline** *(same Mac)* | 1 | `55.9 ms` *(SD `9.87`)* | `89.3 ms` *(SD `36.27`)* | `354.5 ms` | `78%` |
| **Dhakal et al. (CHI 2018)** *(136M keys)* | — | — | `116.25 ± 23.88 ms` | `238.7 ms` | — |
| **CDP / Playwright Instant Click** | 1 | `1.9 ms` *(SD `0.46`)* | — | — | `100%` |

---

## Usage

- **Interactive page**: Open the [live demo](https://openbotdetection.github.io/dual-modality-hold-poc/) or [`index.html`](index.html) locally, click the target button several times, and type 8+ characters.
- **DevTools Console**: Paste [`probe.js`](probe.js) into any page's Console, interact normally, and run `window.__holdProbe()` (`window.__holdProbeStop()` detaches listeners).

## Caveats

Early empirical observation, not a standalone verdict. Password managers, macro utilities, VNC/RDP, and assistive hardware can also produce low-variance holds, and vendors may randomize hold timers in future releases.

## License

[MIT](LICENSE)
