// When a source can't be fetched, keep showing what it listed last time instead of dropping its ice from the page.
// Carried-over slots are marked with `staleSince` (when they were last actually fetched) so the page can say so.

/**
 * @param previous  the last published schedule.json (parsed), or null
 * @param id        the source that just failed
 * @returns         {slots, staleSince}, or null if there's nothing to carry over
 */
export function carryOver(previous, id) {
  const status = previous?.sources?.find((s) => s.id === id);
  if (!status) return null;
  // A source that was already failing keeps its original date: carrying data forward doesn't make it any fresher.
  const staleSince = status.ok ? previous.generatedAt : status.staleSince;
  if (!staleSince) return null;
  const slots = (previous.slots ?? []).filter((s) => s.source === id).map((s) => ({ ...s, staleSince }));
  return slots.length ? { slots, staleSince } : null;
}
