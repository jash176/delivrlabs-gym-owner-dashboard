/**
 * Temporary presentation switches. Pages, routes, feature flags and data are untouched;
 * these only decide what the dashboard and the navigation show.
 * Flip `attendance` and `attendanceNav` to true to bring Attendance back.
 */
export const DASHBOARD_SHOWS = {
  /** Check-ins stat, weekly chart and heatmap, and the Check in shortcut on the dashboard. */
  attendance: false,
} as const;

export const NAV_SHOWS = {
  /** The Attendance item in the sidebar and in the ⌘K palette. The /attendance routes still work by URL. */
  attendance: false,
} as const;
