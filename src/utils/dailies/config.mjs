// Shared configuration for the hybrid Activities dataset.
// Date (YYYY-MM-DD) where the COROS Pace 4 took over from the Strava app.
export const ACTIVITY_SWITCH_DATE = "2026-10-06"

// Pseudo training-load model for Strava CSV activities before the switch date.
// Fitted against COROS API Training Load values from post-switch activities
// (see DAILIES_PLAN.md §6.3).
export const STRAVA_PSEUDO_LOAD = {
  run: {
    // load = max(0, slope * speed_kmh - intercept) * moving_min
    // Fit on 38 COROS runs (Oct–Dec 2026): R² ≈ 0.91, MAE ≈ 10 TL
    slope: 0.477,
    intercept: 1.644,
  },
  walkPerMin: 0.2, // COROS walks average ~0.20 TL/min
  hikePerMin: 0.35, // no COROS-era hikes yet; estimate
  hikeElevationPerMeter: 0.08,
  rideSpeedFactor: 0.08, // load/min = factor * speed_kmh (~0.85/min at 11 km/h)
}
