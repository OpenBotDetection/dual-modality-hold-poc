# Dual-Modality Input Hold Duration PoC

Minimal single-file PoC ([`index.html`](index.html)) and DevTools Console probe ([`probe.js`](probe.js)) measuring sub-millisecond **press-to-release hold durations** across both **mouse** (`mousedown → mouseup`) and **keyboard** (`keydown → keyup`, excluding `KeyboardEvent.repeat` and modifier keys) using standard W3C DOM `event.timeStamp` measurements.

All instrumentation runs strictly locally in the browser (`connect-src 'none'`).

---

## Why Press-to-Release Hold Duration?

Desktop-control AI agents operate the user's real local browser via OS-level synthetic input rather than headless WebDriver or CDP hooks—leaving standard browser fingerprint and extension checks identical to a normal human session.

Most behavioral detectors focus on `mousemove` cadence or inter-keystroke intervals (IKI), both of which have known weaknesses:

- **`pointermove` / `mousemove` intervals** are coalesced by Chromium and aligned to `requestAnimationFrame` (`16.67 ms` / `33.33 ms` multiples), causing high false-positive rates on normal 60 Hz / 120 Hz displays.
- **Inter-keystroke intervals (IKI) and inter-click intervals** can be slowed down by UI speed settings or simple natural-language prompting (e.g., asking an agent to type slowly like a human).

In contrast, **discrete press-to-release hold durations** (`mousedown → mouseup` and `keydown → keyup`) are dispatched immediately by browsers without `rAF` coalescing and reflect the physical press-release actuator—either human finger mechanics or an OS-level synthetic input executor's fixed press-hold-release sleep.

---

## Empirical Observations (December 2026)

We ran a controlled test comparing **OpenAI Skydive** (OS-level desktop agent on macOS) against a same-machine human baseline and large-scale HCI literature across **2 independent macOS machines**, **3 browsers** (`Chrome 155`, `Chrome 159`, `Safari 27.3`), **all 3 UI speed tiers** (`Deliberate`, `Balanced`, `Fast`), and an **adversarial slow-human prompt**:

| Subject / Condition | Runs | Mouse Hold `md→mu` Median (SD) | Mouse in `31.5–35.2 ms` | Key Hold `kd→ku` Median (SD) | Key in `31.5–35.2 ms` | Key IKI `kd→kd` Median | Zero-Drift Clicks |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Skydive · Balanced** *(Chrome & Safari, 2 Macs)* | 8 | `33.0 – 34.4 ms` *(SD `0.41–3.43`)* | `82% – 100%` | `32.9 – 34.2 ms` *(SD `0.44–0.91`)* | `93% – 100%` | `34.8 – 347.8 ms` | `100%` |
| **Skydive · Deliberate** *(UI slowest tier)* | 1 | `33.3 ms` *(SD `0.73`)* | `100%` | `33.8 ms` *(SD `0.71`)* | `100%` | `71.0 ms` | `100%` |
| **Skydive · Fast** *(UI fastest tier)* | 2 | `33.3 – 33.4 ms` *(SD `0.66–0.77`)* | `100%` | `33.6 – 33.9 ms` *(SD `0.47–0.54`)* | `100%` | `62.8 – 64.0 ms` | `100%` |
| **Skydive · Adversarial "Act Human" Prompt** | 1 | `34.0 ms` *(SD `0.87`, n=9)* | `100%` | `33.4 ms` *(SD `0.94`, n=37)* | `97%` | `548.9 ms` *(SD `213`)* | `100%` |
| **Real Human Baseline** *(same Mac, trackpad + keyboard)* | 1 | `55.9 ms` *(SD `9.87`, range `48.3–80.0`)* | `0%` | `89.3 ms` *(SD `36.27`, range `52.5–187.8`)* | `0%` | `354.5 ms` | `78%` |
| **Dhakal et al. (CHI 2018)** *(136M keys, 168k humans)* | — | — | — | `116.25 ± 23.88 ms` *(mean ± SD)* | — | `238.7 ms` *(mean)* | — |
| **CDP / Playwright Instant Click** *(synthetic control)* | 1 | `1.9 ms` *(SD `0.46`)* | `0%` | — | — | — | `100%` |

### Key Takeaways

1. **Invariant across UI speed settings**: Changing Skydive's UI `Mouse speed` (`Deliberate` → `Balanced` → `Fast`) altered inter-click cursor glide intervals (`~129 ms` → `~85 ms` → `~44 ms`) and pointer sample counts (`144` → `32` → `8`), **without changing** the `~33.3 ms` press-to-release hold duration on either mouse or keyboard.
2. **Invariant under adversarial slow-human prompting**: Instructing the agent to pause and type slowly inflated inter-keystroke intervals to `548.9 ± 213 ms` and inter-click intervals to `2,080 ± 1,068 ms`—evading IKI-based pacing checks—while both mouse hold (`34.0 ± 0.87 ms`) and key hold (`33.4 ± 0.94 ms`) remained locked near `33.3 ms`.
3. **Not a `mousemove` / display vsync artifact**: On all runs, `requestAnimationFrame` stayed locked at `60 Hz` (`16.67 ms`, circular concentration `R > 0.92`), while `pointermove Δt` showed only `0%–1.4%` samples in `31.5–35.2 ms`.
4. **Cross-browser persistence**: The same `~33.3 ms` hold cluster appeared identically in both Google Chrome and Apple Safari on macOS, consistent with OS-level event synthesis rather than browser-specific scheduling.
5. **Why `rolloverRate = 0` is excluded**: Our human baseline also showed `0%` key rollover when typing an unfamiliar random alphanumeric string. Rollover should **not** be used alone as an automation flag on random codes.

---

## Reference Detection Rules (`dual_modality_hold_v1`)

The PoC implements a transparent, generalized heuristic classifier (`evaluateDualModalityHold` in [`index.html`](index.html) and [`probe.js`](probe.js)):

| Rule | Condition | Verdict |
| :--- | :--- | :--- |
| `DUAL_MODALITY_33MS_HOLD` | Mouse hold (`n≥4`, med `30.5–36.5 ms`, SD `≤3.5`, `≥65%` in `31.5–35.2 ms`) **AND** Key hold (`n≥6`, med `30.5–36.5 ms`, SD `≤2.5`, `≥70%` in `31.5–35.2 ms`) | `AUTOMATED_AGENT` |
| `DUAL_MODALITY_FIXED_HOLD` | Both modalities (`mN≥5`, `kN≥6`) have low medians (`<45 ms`), low variance (`mSD≤2.2`, `kSD≤1.8`), and `|mMed - kMed| ≤ 4.0 ms` (generalizes to non-33 ms fixed sleep timers) | `AUTOMATED_AGENT` |
| `ULTRA_SHORT_MOUSE_HOLD` / `ULTRA_SHORT_KEY_HOLD` | Synthetic instant press-release (`mMed < 12 ms` with `mSD ≤ 3.0`, or `kMed < 15 ms` with `kSD ≤ 3.0`) | `AUTOMATED_AGENT` |
| `SINGLE_MODALITY_33MS_HOLD` | Only one modality has sufficient tightly clustered `33 ms` samples | `SUSPECT_AUTOMATION` |
| `NATURAL_HOLD_VARIANCE` | `mN≥4` and `kN≥6` with natural human variance outside synthetic clusters | `HUMAN` |

Corroborating modifiers (`ZERO_DRIFT_CLICKS` when `≥95%` clicks have `0 px` `pointerdown→pointerup` drift; `DISCRETE_WHEEL_NO_INERTIA` when wheel events lack macOS inertial deceleration) adjust confidence score only when a primary hold-duration rule fires.

---

## Scope, Limitations & Caveats

- **Not a standalone silver bullet**: This repository documents an empirical observation and measurement methodology—not a production-ready sole verdict.
- **Small human control sample**: Broader cross-OS, cross-hardware, and accessibility testing is needed.
- **Known legitimate non-human-like sources**: Password managers with auto-type, macro utilities, remote desktop software (VNC/RDP), and assistive input devices can produce low-variance synthetic hold durations and must be considered in real deployments.
- **Easily mutable by vendors**: Because the `~33.3 ms` duration likely reflects an executor timing parameter (e.g., a 30 Hz frame or fixed press-release sleep), future agent releases could randomize hold durations.

---

## Usage

- **Local HTML PoC**: Open [`index.html`](index.html) directly in any browser, click the button a few times and type into the input box to view live hold-duration statistics and JSON output.
- **DevTools Console**: Paste [`probe.js`](probe.js) into DevTools Console on any webpage, click and type normally, then run `window.__holdProbe()` to inspect live dual-modality hold statistics (`window.__holdProbeStop()` detaches listeners).

## References

- V. Dhakal, A. M. Feit, P. O. Kristensson, and A. Oulasvirta, *"Observations on Typing from 136 Million Keystrokes,"* Proceedings of the 2018 CHI Conference on Human Factors in Computing Systems (CHI '18), 2018.

## License

[MIT](LICENSE)
