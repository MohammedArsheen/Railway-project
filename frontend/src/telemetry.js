/** Convert an actual API response to the existing layout without inventing coach readings. */
export function mergeTrains(layout, payload) {
  if (!Array.isArray(payload) || !payload.length) throw new Error('Invalid train response');
  const result = {};
  for (const item of payload) {
    const base = layout[item.train_id];
    if (!base) continue;
    if (!Array.isArray(item.coaches)) throw new Error('Missing coaches');
    const seen = new Set();
    const coaches = item.coaches.map((coach) => {
      if (!coach.coach_id || seen.has(coach.coach_id) || !Number.isFinite(coach.occupancy_percentage) ||
          coach.occupancy_percentage < 0 || coach.occupancy_percentage > 100 ||
          !Number.isFinite(coach.passenger_count) || coach.passenger_count < 0) {
        throw new Error('Invalid coach telemetry');
      }
      seen.add(coach.coach_id);
      return { ...coach };
    });
    result[item.train_id] = { ...base, ...item, coaches };
  }
  for (const id of Object.keys(layout)) {
    if (!result[id]) result[id] = { ...layout[id], coaches: [] };
  }
  return result;
}

export function sourceLabel(coach, demoMode = false, connected = true) {
  if (demoMode) return 'Illustrative demo (not camera data)';
  if (!connected) return 'API offline · last report unavailable';
  if (!coach || coach.source === 'seeded_demo' || !coach.observed_at) return 'Awaiting telemetry';
  const labels = { camera: 'Camera report', recorded: 'Recorded-video report', synthetic: 'Synthetic test', manual: 'Manual test' };
  return (labels[coach.source] || 'Unknown source') + (coach.telemetry_status === 'stale' ? ' · stale' : ' · fresh');
}

export function usable(coach, demoMode = false, connected = true) {
  return demoMode || (connected && Boolean(coach.observed_at) && coach.source !== 'seeded_demo' && coach.telemetry_status === 'fresh');
}

export function displayPercent(coach, demo = false, connected = true) {
  return usable(coach, demo, connected) ? coach.occupancy_percentage + '%' : '—';
}

export function displayCount(coach, demo = false, connected = true) {
  return usable(coach, demo, connected) ? coach.passenger_count : '—';
}

export function displayBand(coach, demo = false, connected = true) {
  if (!usable(coach, demo, connected)) return 'unknown';
  return coach.occupancy_percentage >= 75 ? 'high' : coach.occupancy_percentage >= 40 ? 'medium' : 'low';
}

export function cameraStats(trains, connected) {
  const coaches = Object.values(trains).flatMap(t => t.coaches);
  return { configured: coaches.length,
    fresh: connected ? coaches.filter(c => c.source === 'camera' && usable(c, false, true)).length : 0,
    stale: connected ? coaches.filter(c => c.source === 'camera' && c.telemetry_status === 'stale').length : 0 };
}
