"use strict";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY_PATTERNS = {
  2: [0, 3],
  3: [0, 3, 5],
  4: [0, 2, 4, 6],
  5: [0, 1, 3, 4, 6],
  6: [0, 1, 2, 3, 4, 6],
  7: [0, 1, 2, 3, 4, 5, 6]
};

const LIMITS = {
  minWeeklyHours: 2,
  maxWeeklyHours: 20,
  minutesPerHour: 60,
  durationStep: 5,
  minSessionMinutes: 20
};

const SESSION_LIBRARY = {
  running: {
    long: ["Long aerobic run", "Build durable endurance", "R"],
    high: ["Controlled intervals", "Develop speed with quality form", "↗"],
    moderate: ["Steady run", "Sustain a comfortably strong rhythm", "R"],
    low: ["Easy aerobic run", "Accumulate relaxed, conversational work", "R"],
    recovery: ["Mobility + easy walk", "Restore range and keep moving", "M"]
  },
  cycling: {
    long: ["Long endurance ride", "Build aerobic durability", "C"],
    high: ["Bike intervals", "Develop power in controlled efforts", "↗"],
    moderate: ["Tempo ride", "Hold a steady, purposeful rhythm", "C"],
    low: ["Easy spin", "Low-pressure aerobic volume", "C"],
    recovery: ["Mobility + easy walk", "Restore range and keep moving", "M"]
  },
  strength: {
    long: ["Full-body strength", "Practice the main movement patterns", "S"],
    high: ["Heavy strength", "Focused compound lifts with full rests", "↗"],
    moderate: ["Strength volume", "Build capacity with controlled sets", "S"],
    low: ["Technique + accessories", "Quality reps without chasing fatigue", "S"],
    recovery: ["Mobility + easy cardio", "Move gently and restore range", "M"]
  }
};

function byId(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing required element: #${id}`);
  return element;
}

const elements = {
  form: byId("planner-form"),
  results: byId("results"),
  hoursInput: byId("weekly-hours"),
  formError: byId("form-error"),
  totalTime: byId("total-time"),
  sessionCount: byId("session-count"),
  restCount: byId("rest-count"),
  phaseLabel: byId("phase-label"),
  planHeadline: byId("plan-headline"),
  schedule: byId("schedule"),
  allocationBar: byId("allocation-bar"),
  allocationLegend: byId("allocation-legend"),
  rationaleCopy: byId("rationale-copy"),
  copyButton: byId("copy-button"),
  copyIcon: byId("copy-icon"),
  copyLabel: byId("copy-label"),
  copyStatus: byId("copy-status"),
  editButton: byId("edit-button"),
  resetButton: byId("reset-button")
};

let currentPlan = null;
let copyFeedbackTimer = null;

function getInputs() {
  const data = new FormData(elements.form);
  return {
    weeklyHours: Number(data.get("weeklyHours")),
    trainingDays: Number(data.get("trainingDays")),
    focus: data.get("focus"),
    experience: data.get("experience"),
    phase: data.get("phase"),
    longDay: Number(data.get("longDay"))
  };
}

function validate(input) {
  if (!Number.isFinite(input.weeklyHours) || input.weeklyHours < LIMITS.minWeeklyHours || input.weeklyHours > LIMITS.maxWeeklyHours) {
    return "Choose weekly time between 2 and 20 hours.";
  }
  const total = Math.round(input.weeklyHours * LIMITS.minutesPerHour / LIMITS.durationStep) * LIMITS.durationStep;
  if (total < input.trainingDays * LIMITS.minSessionMinutes) {
    return `${formatTime(total)} is too little for ${input.trainingDays} useful sessions. Add time or choose fewer training days.`;
  }
  return "";
}

function chooseTrainingDays(count, longDay) {
  return DAY_PATTERNS[count].map(offset => (longDay + offset) % 7).sort((a, b) => a - b);
}

function hardSessionCount(input) {
  if (input.trainingDays < 3 || input.experience === "beginner") return input.phase === "build" && input.trainingDays >= 3 ? 1 : 0;
  if (input.experience === "advanced" && input.phase === "build" && input.trainingDays >= 5) return 2;
  return 1;
}

function circularDistance(a, b) {
  const difference = Math.abs(a - b);
  return Math.min(difference, 7 - difference);
}

function assignIntensities(trainingDays, longDay, input) {
  const assignments = new Map(trainingDays.map(day => [day, "low"]));
  assignments.set(longDay, input.phase === "build" && input.experience !== "beginner" ? "moderate" : "low");

  const wantedHigh = hardSessionCount(input);
  const candidates = trainingDays
    .filter(day => day !== longDay)
    .sort((a, b) => circularDistance(b, longDay) - circularDistance(a, longDay) || a - b);
  const highDays = [];
  for (const day of candidates) {
    const touchesHigh = highDays.some(other => circularDistance(day, other) === 1);
    if (!touchesHigh && highDays.length < wantedHigh) highDays.push(day);
  }
  highDays.forEach(day => assignments.set(day, "high"));

  const moderateCandidate = candidates.find(day => assignments.get(day) === "low" && highDays.every(high => circularDistance(day, high) > 1));
  if (moderateCandidate !== undefined && input.trainingDays >= 4 && input.phase !== "base") {
    assignments.set(moderateCandidate, "moderate");
  }
  return assignments;
}

function allocateDurations(totalMinutes, trainingDays, longDay, intensities, input) {
  const longWeight = input.focus === "strength" ? 1.3 : input.experience === "beginner" ? 1.35 : 1.6;
  const weights = trainingDays.map(day => {
    if (day === longDay) return longWeight;
    if (intensities.get(day) === "high") return 1.08;
    if (intensities.get(day) === "moderate") return 1;
    return .86;
  });
  const base = LIMITS.minSessionMinutes;
  const remainingUnits = (totalMinutes - trainingDays.length * base) / LIMITS.durationStep;
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
  const rawUnits = weights.map(weight => remainingUnits * weight / weightTotal);
  const units = rawUnits.map(Math.floor);
  let leftovers = Math.round(remainingUnits - units.reduce((sum, unit) => sum + unit, 0));
  rawUnits
    .map((raw, index) => ({ index, fraction: raw - Math.floor(raw) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index)
    .forEach(item => { if (leftovers-- > 0) units[item.index] += 1; });
  return new Map(trainingDays.map((day, index) => [day, base + units[index] * LIMITS.durationStep]));
}

function sessionFor(focus, type, sequence) {
  if (focus !== "hybrid") return SESSION_LIBRARY[focus][type];
  const discipline = sequence % 2 === 0 ? "running" : "cycling";
  return SESSION_LIBRARY[discipline][type];
}

function buildPlan(input) {
  const totalMinutes = Math.round(input.weeklyHours * LIMITS.minutesPerHour / LIMITS.durationStep) * LIMITS.durationStep;
  const trainingDays = chooseTrainingDays(input.trainingDays, input.longDay);
  const intensities = assignIntensities(trainingDays, input.longDay, input);
  const durations = allocateDurations(totalMinutes, trainingDays, input.longDay, intensities, input);
  let sequence = 0;
  const sessions = DAYS.map((dayName, dayIndex) => {
    if (!trainingDays.includes(dayIndex)) {
      const recovery = SESSION_LIBRARY.running.recovery;
      return { dayName, dayIndex, isRest: true, title: "Recovery day", purpose: recovery[1], icon: "○", duration: 0, intensity: "Recovery" };
    }
    const isLong = dayIndex === input.longDay;
    const intensity = intensities.get(dayIndex);
    const details = sessionFor(input.focus, isLong ? "long" : intensity, sequence++);
    return { dayName, dayIndex, isRest: false, isLong, title: details[0], purpose: details[1], icon: details[2], duration: durations.get(dayIndex), intensity: capitalize(intensity) };
  });
  return { input, totalMinutes, trainingDays, sessions };
}

function renderPlan(plan) {
  currentPlan = plan;
  const { input, sessions, totalMinutes } = plan;
  elements.totalTime.textContent = formatTime(totalMinutes);
  elements.sessionCount.textContent = input.trainingDays;
  elements.restCount.textContent = 7 - input.trainingDays;
  elements.phaseLabel.textContent = capitalize(input.phase);
  const sessionWord = input.trainingDays === 1 ? "session" : "sessions";
  const recoveryDays = 7 - input.trainingDays;
  elements.planHeadline.textContent = `${input.trainingDays} focused ${sessionWord}. ${recoveryDays ? `${recoveryDays} ${recoveryDays === 1 ? "day" : "days"} to absorb the work.` : "Intensity still alternates to manage load."}`;

  elements.schedule.replaceChildren(...sessions.map(createSessionCard));

  renderAllocation(sessions, totalMinutes);
  elements.rationaleCopy.textContent = rationaleFor(plan);
  elements.results.classList.add("is-visible");
}

function createElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createSessionCard(session) {
  const card = createElement("article", ["day-card", session.isRest && "rest", session.isLong && "long"].filter(Boolean).join(" "));
  card.append(createElement("span", "day-name", session.dayName.slice(0, 3)));
  if (session.isLong) card.append(createElement("span", "long-label", "Long"));

  const icon = createElement("span", "session-icon", session.icon);
  icon.setAttribute("aria-hidden", "true");
  const metadata = createElement("div", "session-meta");
  metadata.append(
    createElement("strong", "", session.isRest ? "—" : formatTime(session.duration)),
    createElement("span", `intensity ${session.intensity.toLowerCase()}`, session.intensity)
  );
  card.append(
    icon,
    createElement("h4", "", session.title),
    createElement("p", "session-purpose", session.purpose),
    metadata
  );
  return card;
}

function renderAllocation(sessions, totalMinutes) {
  const totals = { low: 0, moderate: 0, high: 0 };
  sessions.filter(session => !session.isRest).forEach(session => { totals[session.intensity.toLowerCase()] += session.duration; });
  const activeLevels = Object.entries(totals).filter(([, minutes]) => minutes > 0);
  const segments = activeLevels.map(([level, minutes]) => {
    const segment = createElement("span", level);
    segment.style.width = `${minutes / totalMinutes * 100}%`;
    return segment;
  });
  elements.allocationBar.replaceChildren(...segments);
  elements.allocationBar.setAttribute("aria-label", activeLevels.map(([level, minutes]) => `${capitalize(level)} ${Math.round(minutes / totalMinutes * 100)} percent`).join(", "));

  const legendItems = activeLevels.map(([level, minutes]) => {
    const item = createElement("span");
    item.append(createElement("i", level), document.createTextNode(`${capitalize(level)} · ${formatTime(minutes)} (${Math.round(minutes / totalMinutes * 100)}%)`));
    return item;
  });
  elements.allocationLegend.replaceChildren(...legendItems);
}

function rationaleFor(plan) {
  const { input, sessions } = plan;
  const highCount = sessions.filter(session => session.intensity === "High").length;
  const focusLabel = input.focus === "hybrid" ? "running and cycling" : input.focus;
  const phaseText = input.phase === "base" ? "prioritises repeatable aerobic work" : input.phase === "build" ? "adds purposeful quality while protecting recovery" : "keeps key qualities active without excessive load";
  const intensityText = highCount ? `${highCount} higher-intensity ${highCount === 1 ? "session is" : "sessions are"} separated by easier work` : "the week stays intentionally low intensity at this experience and phase";
  return `Your ${capitalize(input.phase)} week ${phaseText}. The longest ${focusLabel} session sits on ${DAYS[input.longDay]}, as requested, and ${intensityText}. Every planned minute fits within your ${formatTime(plan.totalMinutes)} capacity.`;
}

function copyText(plan) {
  const lines = [
    `MY ${plan.input.focus.toUpperCase()} TRAINING WEEK — ${formatTime(plan.totalMinutes)}`,
    `Phase: ${capitalize(plan.input.phase)} · Experience: ${capitalize(plan.input.experience)}`,
    ""
  ];
  plan.sessions.forEach(session => {
    lines.push(`${session.dayName}: ${session.isRest ? "Recovery day" : `${session.title} — ${formatTime(session.duration)}, ${session.intensity}`}`);
    lines.push(`  ${session.purpose}`);
  });
  lines.push("", `Why: ${rationaleFor(plan)}`, "", "Planning prototype only — not medical advice.");
  return lines.join("\n");
}

async function copyPlan() {
  if (!currentPlan) return;
  const text = copyText(currentPlan);
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.append(area);
      area.select();
      const copied = document.execCommand("copy");
      area.remove();
      if (!copied) throw new Error("The browser rejected the clipboard fallback.");
    }
    window.clearTimeout(copyFeedbackTimer);
    elements.copyButton.classList.add("copied");
    elements.copyIcon.textContent = "✓";
    elements.copyLabel.textContent = "Plan copied";
    elements.copyStatus.textContent = "Ready to paste anywhere.";
    copyFeedbackTimer = window.setTimeout(() => {
      elements.copyButton.classList.remove("copied");
      elements.copyIcon.textContent = "▣";
      elements.copyLabel.textContent = "Copy plan";
      elements.copyStatus.textContent = "";
    }, 2400);
  } catch (error) {
    console.error("Unable to copy the training plan:", error);
    elements.copyStatus.textContent = "Copy was blocked. Select and copy the plan manually.";
  }
}

function formatTime(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!hours) return `${remainder}m`;
  return remainder ? `${hours}h ${String(remainder).padStart(2, "0")}m` : `${hours}h 00m`;
}

function capitalize(value) { return value.charAt(0).toUpperCase() + value.slice(1); }

// Run with ?selftest=1 to verify every supported input combination in-browser.
function runSelfTests() {
  let tested = 0;
  for (let weeklyHours = 2; weeklyHours <= 20; weeklyHours += .5) {
    for (let trainingDays = 2; trainingDays <= 7; trainingDays += 1) {
      for (const focus of ["running", "cycling", "hybrid", "strength"]) {
        for (const experience of ["beginner", "intermediate", "advanced"]) {
          for (const phase of ["base", "build", "maintain"]) {
            for (let longDay = 0; longDay < 7; longDay += 1) {
              const input = { weeklyHours, trainingDays, focus, experience, phase, longDay };
              if (validate(input)) continue;
              const plan = buildPlan(input);
              const active = plan.sessions.filter(session => !session.isRest);
              const highs = active.filter(session => session.intensity === "High").map(session => session.dayIndex);
              const adjacentHighs = highs.some((day, index) => highs.some((other, otherIndex) => index < otherIndex && circularDistance(day, other) === 1));
              const valid = active.length === trainingDays
                && active.some(session => session.dayIndex === longDay && session.isLong)
                && active.reduce((sum, session) => sum + session.duration, 0) === plan.totalMinutes
                && active.every(session => session.duration >= 20 && session.duration % 5 === 0)
                && !adjacentHighs;
              if (!valid) throw new Error(`Planner invariant failed for ${JSON.stringify(input)}`);
              tested += 1;
            }
          }
        }
      }
    }
  }
  return tested;
}

elements.form.addEventListener("submit", event => {
  event.preventDefault();
  const input = getInputs();
  const error = validate(input);
  elements.formError.hidden = !error;
  elements.formError.textContent = error;
  if (error) return;
  renderPlan(buildPlan(input));
  elements.results.scrollIntoView({ behavior: "smooth", block: "start" });
});

document.querySelectorAll("[data-change]").forEach(button => button.addEventListener("click", () => {
  const change = Number(button.dataset.change);
  const currentHours = Number(elements.hoursInput.value) || LIMITS.minWeeklyHours;
  elements.hoursInput.value = Math.max(LIMITS.minWeeklyHours, Math.min(LIMITS.maxWeeklyHours, currentHours + change));
}));
elements.copyButton.addEventListener("click", copyPlan);
elements.editButton.addEventListener("click", () => elements.form.scrollIntoView({ behavior: "smooth", block: "start" }));
elements.resetButton.addEventListener("click", () => {
  window.clearTimeout(copyFeedbackTimer);
  elements.form.reset();
  elements.formError.hidden = true;
  elements.results.classList.remove("is-visible");
  elements.form.scrollIntoView({ behavior: "smooth", block: "start" });
  window.setTimeout(() => elements.hoursInput.focus(), 350);
});

renderPlan(buildPlan(getInputs()));
if (new URLSearchParams(window.location.search).has("selftest")) {
  const tested = runSelfTests();
  document.documentElement.dataset.selftest = `passed-${tested}`;
}
