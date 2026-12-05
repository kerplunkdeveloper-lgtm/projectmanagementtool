/**
 * Wraps an argument-less async request so callers that ask at the same time share
 * ONE network request instead of firing duplicates.
 *
 * Example: on dashboard load, Dashboardmain, DashboardCards and ContentCalendarOverview
 * all dispatch getUsers() within the same moment -> only one GET /users is sent.
 *
 * Once the request settles, the next call starts a fresh request (no stale caching).
 */
export const shareInFlight = (requestFn) => {
  let pending = null;
  return () => {
    if (!pending) {
      pending = Promise.resolve()
        .then(requestFn)
        .finally(() => {
          pending = null;
        });
    }
    return pending;
  };
};

export default shareInFlight;
