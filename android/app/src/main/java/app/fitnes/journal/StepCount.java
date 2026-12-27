package app.fitnes.journal;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * A day's steps from Health Connect's records, counted exactly as the app does it
 * (samsungDay in src/lib/healthMap.ts): the widget must never disagree with the app.
 */
final class StepCount {
    static final class Rec {
        final String source;
        final int device;
        final long start, end, steps;
        Rec(String source, int device, long start, long end, long steps) { this.source = source; this.device = device; this.start = start; this.end = end; this.steps = steps; }
    }

    static final class Day {
        final int steps, activeMin;
        Day(int steps, int activeMin) { this.steps = steps; this.activeMin = activeMin; }
    }

    private static final long MIN = 60_000L;
    /** Steps per minute from which a minute counts as active. */
    private static final int ACTIVE_SPM = 40;
    /** A record this long is Samsung's running total of the day, not a walk. */
    private static final long DAY_LONG = 12 * 60 * MIN;
    private static final double MAX_ACTIVE_SCALE = 1.5;

    static boolean isSamsung(String source) {
        String s = source == null ? "" : source.toLowerCase(java.util.Locale.ROOT);
        return s.contains("shealth") || s.contains("samsung");
    }

    static boolean hasSamsung(List<Rec> recs) {
        for (Rec r : recs) if (isSamsung(r.source)) return true;
        return false;
    }

    /** Null when Samsung Health wrote nothing (with anySource: when nobody did). */
    static Day of(List<Rec> records, boolean anySource) {
        List<Rec> own = new ArrayList<>();
        long dayTotal = -1;
        boolean any = false;
        for (Rec r : records) {
            if (r.steps <= 0 || !(anySource || isSamsung(r.source))) continue;
            any = true;
            if (r.end - r.start >= DAY_LONG) dayTotal = Math.max(dayTotal, r.steps); else own.add(r);
        }
        if (!any) return null;
        if (own.isEmpty()) return new Day((int) dayTotal, 0);
        Set<String> seen = new HashSet<>();
        Map<Integer, Map<Long, Double>> devices = new HashMap<>();
        for (Rec r : own) {
            if (!seen.add(r.device + "|" + r.start + "|" + r.end + "|" + r.steps)) continue;
            long e = r.end > r.start ? r.end : r.start + MIN;
            Map<Long, Double> minutes = devices.computeIfAbsent(r.device, k -> new HashMap<>());
            for (long m = Math.floorDiv(r.start, MIN); m * MIN < e; m++) {
                long overlap = Math.min(e, (m + 1) * MIN) - Math.max(r.start, m * MIN);
                if (overlap > 0) minutes.merge(m, (double) r.steps * overlap / (e - r.start), Double::sum);
            }
        }
        Map<Long, Double> best = new HashMap<>();
        for (Map<Long, Double> minutes : devices.values()) for (Map.Entry<Long, Double> x : minutes.entrySet()) best.merge(x.getKey(), x.getValue(), Math::max);
        double steps = 0;
        long active = 0;
        for (double v : best.values()) { steps += v; if (v >= ACTIVE_SPM) active++; }
        if (dayTotal > steps && steps > 0) active = Math.round(active * Math.min(MAX_ACTIVE_SCALE, dayTotal / steps));
        return new Day((int) Math.round(dayTotal >= 0 ? dayTotal : steps), (int) active);
    }

    private StepCount() { }
}
