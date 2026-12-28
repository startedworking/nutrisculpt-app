// Pure, framework-free helpers for the Example Aerobic Session Planner and the
// Weekly Physical Activity Guidance card. No heart rate formulas live here:
// callers pass in the already-calculated ranges from lib/calculators.mjs.

export const SESSION_DURATIONS = Object.freeze([20, 30, 45, 60]);
export const DEFAULT_SESSION_DURATION = 30;

export const SESSION_APPROACHES = Object.freeze({
  steady: "Steady Moderate-Intensity Activity",
  mixed: "Mixed-Intensity Activity",
});
export const DEFAULT_SESSION_APPROACH = "steady";

// Illustrative NutriSculpt templates — not individualized recommendations and
// not attributed to WHO or ACSM.
const SESSION_TEMPLATES = Object.freeze({
  20: Object.freeze({ warmup: 5, conditioning: 10, cooldown: 5 }),
  30: Object.freeze({ warmup: 5, conditioning: 20, cooldown: 5 }),
  45: Object.freeze({ warmup: 10, conditioning: 25, cooldown: 10 }),
  60: Object.freeze({ warmup: 10, conditioning: 40, cooldown: 10 }),
});

// Illustrative vigorous-effort share of the conditioning phase. Not presented
// as scientifically optimal or clinically prescribed.
export const VIGOROUS_EFFORT_FRACTION = 0.25;

// WHO general adult guidance: one minute of vigorous activity approximately
// corresponds to two minutes of moderate activity.
export const MODERATE_EQUIVALENT_PER_VIGOROUS = 2;

export const WHO_WEEKLY_GUIDANCE = Object.freeze({
  moderate: Object.freeze({ min: 150, max: 300 }),
  vigorous: Object.freeze({ min: 75, max: 150 }),
  muscleStrengtheningDaysPerWeek: 2,
});

export const VIGOROUS_ACKNOWLEDGMENT_TEXT =
  "I am accustomed to vigorous exercise and have no known health or exercise restrictions that prevent me from performing it.";

export function isSupportedDuration(duration) {
  return Number.isInteger(duration) && Object.hasOwn(SESSION_TEMPLATES, duration);
}

export function getSessionTemplate(duration) {
  if (!isSupportedDuration(duration)) return null;
  const template = SESSION_TEMPLATES[duration];
  return {
    duration,
    warmup: template.warmup,
    conditioning: template.conditioning,
    cooldown: template.cooldown,
  };
}

// Whole-minute illustrative vigorous allocation (25% of conditioning, rounded).
export function getVigorousMinutes(conditioningMinutes) {
  if (!Number.isFinite(conditioningMinutes) || conditioningMinutes <= 0) return 0;
  return Math.round(conditioningMinutes * VIGOROUS_EFFORT_FRACTION);
}

const SEGMENT_PURPOSE = Object.freeze({
  warmup: "Gradually raise your heart rate and prepare for the session.",
  moderate:
    "Sustain a manageable aerobic effort; you should be able to talk but not sing.",
  moderateRecovery:
    "Moderate activity and recovery; some recovery minutes may be lighter intensity.",
  vigorous:
    "Shorter vigorous efforts distributed with suitable recovery periods; the total is illustrative vigorous time.",
  cooldown: "Gradually reduce intensity and let your heart rate return toward resting.",
});

function buildSegments({ warmup, moderate, vigorous, cooldown }) {
  const segments = [
    {
      id: "warmup",
      label: "Warm-up",
      minutes: warmup,
      intensity: "Easy intensity",
      purpose: SEGMENT_PURPOSE.warmup,
    },
  ];
  if (moderate > 0) {
    segments.push({
      id: "moderate",
      label: vigorous > 0 ? "Moderate activity and recovery" : "Moderate activity",
      minutes: moderate,
      intensity: "Moderate intensity",
      purpose: vigorous > 0 ? SEGMENT_PURPOSE.moderateRecovery : SEGMENT_PURPOSE.moderate,
    });
  }
  if (vigorous > 0) {
    segments.push({
      id: "vigorous",
      label: "Vigorous efforts",
      minutes: vigorous,
      intensity: "Vigorous intensity",
      purpose: SEGMENT_PURPOSE.vigorous,
    });
  }
  segments.push({
    id: "cooldown",
    label: "Cool-down",
    minutes: cooldown,
    intensity: "Easy intensity",
    purpose: SEGMENT_PURPOSE.cooldown,
  });
  return segments;
}

// Build the illustrative session plan. Returns null for unsupported durations
// or unknown approaches. Mixed-intensity plans require explicit vigorous
// acknowledgment; without it the vigorous example is suppressed
// (needsVigorousAcknowledgment = true, vigorousMinutes = 0).
export function buildSessionPlan({ duration, approach, vigorousAcknowledged = false }) {
  const template = getSessionTemplate(duration);
  if (!template) return null;
  if (approach !== "steady" && approach !== "mixed") return null;

  const { warmup, conditioning, cooldown } = template;

  if (approach === "mixed" && !vigorousAcknowledged) {
    return {
      duration,
      approach,
      warmup,
      conditioning,
      cooldown,
      moderateMinutes: conditioning,
      vigorousMinutes: 0,
      needsVigorousAcknowledgment: true,
      segments: buildSegments({ warmup, moderate: conditioning, vigorous: 0, cooldown }),
    };
  }

  const vigorous = approach === "mixed" ? getVigorousMinutes(conditioning) : 0;
  const moderate = conditioning - vigorous;

  return {
    duration,
    approach,
    warmup,
    conditioning,
    cooldown,
    moderateMinutes: moderate,
    vigorousMinutes: vigorous,
    needsVigorousAcknowledgment: false,
    segments: buildSegments({ warmup, moderate, vigorous, cooldown }),
  };
}

// Potential weekly contribution of the selected example session. Recovery
// minutes in mixed sessions are conditional, never automatically moderate.
export function getWeeklyContribution(plan) {
  if (!plan || plan.needsVigorousAcknowledgment) return null;

  if (plan.approach === "steady") {
    return {
      moderateMinutes: plan.moderateMinutes,
      vigorousMinutes: 0,
      moderateEquivalentMinutes: plan.moderateMinutes,
      moderateIsConditional: false,
      moderateEquivalentIsConditional: false,
    };
  }

  return {
    moderateMinutes: plan.moderateMinutes,
    vigorousMinutes: plan.vigorousMinutes,
    moderateEquivalentMinutes:
      plan.moderateMinutes + MODERATE_EQUIVALENT_PER_VIGOROUS * plan.vigorousMinutes,
    moderateIsConditional: true,
    moderateEquivalentIsConditional: true,
  };
}

// Resolve which calculated ranges feed the planner. HRR requires a valid
// resting heart rate; when unavailable the planner falls back to % Max HR and
// never keeps stale HRR values.
export function resolveReferenceRanges({
  methodId,
  percentMaxRanges,
  hrrRanges,
  hrrUnavailableReason = "Heart Rate Reserve requires a valid resting heart rate.",
}) {
  const percent = {
    methodId: "percent",
    available: !!percentMaxRanges,
    moderate: percentMaxRanges?.moderate ?? null,
    vigorous: percentMaxRanges?.vigorous ?? null,
    fellBack: false,
  };

  if (methodId !== "hrr") return percent;
  if (hrrRanges) {
    return {
      methodId: "hrr",
      available: true,
      moderate: hrrRanges.moderate,
      vigorous: hrrRanges.vigorous,
      fellBack: false,
    };
  }
  return { ...percent, fellBack: true, fallbackReason: hrrUnavailableReason };
}