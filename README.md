# Adaptive Training Week Planner

**Live demo:** [lucent-vacherin-eadecf.netlify.app](https://lucent-vacherin-eadecf.netlify.app/)

## Problem selected

Generic training plans often ignore the shape of a person's real week. This prototype turns six practical constraints—available time, training frequency, primary focus, experience, phase, and preferred long-session day—into a realistic seven-day outline.

## Product reasoning

The useful product moment is not another form or a fully prescribed coaching plan. It is the fast translation from “I have six hours and four days” to a week someone can understand and act on. The output therefore leads with session purpose, duration, and intensity, explains its trade-offs, and stays easy to copy or revise.

The restrained blue/teal visual language, editorial typography, and purpose-first schedule are intended to feel at home in a modern AI fitness product without imitating a generic dashboard.

## Features

- Inputs for weekly capacity, training days, focus, experience, phase, and long-session day
- Deterministic generation for running, cycling, hybrid, and strength weeks
- Exact five-minute allocation of the requested weekly capacity
- Explicit recovery days and separation of high-intensity sessions
- Responsive seven-day schedule with purpose, duration, and intensity
- Intensity distribution bar and tailored planning rationale
- Helpful validation for impractical time/frequency combinations
- Copy-to-clipboard success feedback, edit, and full reset controls
- Accessible labels, keyboard focus states, contrast, live status, and reduced-motion support
- No dependencies, tracking, network calls, or external assets

## Technical decisions

The app uses static HTML, CSS, and vanilla JavaScript so the folder can be deployed directly with Netlify Drop. Planning logic is kept separate from DOM rendering in `app.js`.

The algorithm first anchors a repeatable day pattern to the chosen long-session day. It assigns training intensity from experience and phase, then keeps high-intensity days non-consecutive. Durations are allocated in exact five-minute units with a minimum useful session length and a larger weighting for the long session. Remainder units are distributed deterministically, so displayed durations always sum to the requested capacity.

This is deliberately a constraint-aware outline, not a claim of physiological or medical precision.

## Validation performed

- JavaScript syntax check
- Exhaustive in-browser self-test across 55,692 valid combinations covering all focuses, phases, experience levels, long-session days, supported frequencies, and half-hour capacities
- Exact-duration invariant across the supported time/day range
- No consecutive high-intensity sessions, including across Sunday/Monday
- Long-session placement invariant for all seven preferred days
- Low-capacity/high-frequency validation path
- Clipboard fallback for local `file://` use
- Desktop and narrow mobile layout inspection
- Keyboard-visible focus and reduced-motion behavior

## Known limitations

- It does not account for injury history, equipment, precise daily availability, completed workouts, or fatigue data.
- “Hybrid” alternates running and cycling; it does not yet let the user set a discipline ratio.
- The output is a planning outline and intentionally stops short of prescribing sets, reps, intervals, or pace zones.
- Inputs are not persisted between visits.

## Run and deploy

Open `index.html` directly in a browser. No build step is required.

To deploy, drag the entire `adaptive-training-week-planner` folder into [Netlify Drop](https://app.netlify.com/drop), then use the generated public URL in the assessment.

Append `?selftest=1` to the local `index.html` URL to rerun the exhaustive deterministic invariant test. A passing run adds `data-selftest="passed-55692"` to the root HTML element.
