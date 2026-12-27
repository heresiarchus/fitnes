package app.fitnes.journal;

import android.content.Context;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.AggregateRecordsResponse;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.StepsRecord;
import android.os.OutcomeReceiver;
import android.util.Log;

import androidx.annotation.RequiresApi;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executor;
import java.util.function.Consumer;

/** Reads today's steps from Health Connect without the app's page (Android 14 and newer). */
@RequiresApi(34)
final class HealthSteps {
    /** A page holds up to this many records; more pages than this in a day means something is wrong. */
    private static final int PAGE = 1000, MAX_PAGES = 5;

    private final HealthConnectManager hc;
    private final Executor ex;
    private final Instant from;
    private final TimeInstantRangeFilter range;
    private final Consumer<StepCount.Day> done;
    private final List<StepCount.Rec> recs = new ArrayList<>();
    private int pages = 0;

    /** @param done gets the day's count, or null when it couldn't be read or there is nothing yet */
    static void today(Context ctx, Instant from, Instant to, Executor ex, Consumer<StepCount.Day> done) {
        HealthConnectManager hc = ctx.getSystemService(HealthConnectManager.class);
        if (hc == null) { done.accept(null); return; }
        new HealthSteps(hc, from, to, ex, done).page(-1);
    }

    private HealthSteps(HealthConnectManager hc, Instant from, Instant to, Executor ex, Consumer<StepCount.Day> done) {
        this.hc = hc; this.from = from; this.ex = ex; this.done = done;
        range = new TimeInstantRangeFilter.Builder().setStartTime(from).setEndTime(to).build();
    }

    private void page(long token) {
        ReadRecordsRequestUsingFilters.Builder<StepsRecord> b = new ReadRecordsRequestUsingFilters.Builder<>(StepsRecord.class).setTimeRangeFilter(range).setPageSize(PAGE);
        if (token != -1) b.setPageToken(token); else b.setAscending(true);
        try {
            hc.readRecords(b.build(), ex, new OutcomeReceiver<ReadRecordsResponse<StepsRecord>, HealthConnectException>() {
                @Override public void onResult(ReadRecordsResponse<StepsRecord> r) {
                    for (StepsRecord x : r.getRecords()) {
                        recs.add(new StepCount.Rec(x.getMetadata().getDataOrigin().getPackageName(), x.getMetadata().getDevice().getType(),
                            x.getStartTime().toEpochMilli(), x.getEndTime().toEpochMilli(), x.getCount()));
                    }
                    if (r.getNextPageToken() != -1 && ++pages < MAX_PAGES) page(r.getNextPageToken()); else count();
                }
                @Override public void onError(HealthConnectException e) { failed(e); }
            });
        } catch (RuntimeException e) {
            failed(e);
        }
    }

    private void failed(Exception e) {
        Log.w("Fitnes", "steps not read", e);
        done.accept(null);
    }

    private void count() {
        // A walk over midnight belongs to the day it began, as in the app.
        recs.removeIf((r) -> r.start < from.toEpochMilli());
        StepCount.Day samsung = StepCount.of(recs, false);
        if (samsung != null) { done.accept(samsung); return; }
        StepCount.Day any = StepCount.of(recs, true);
        if (any == null) { done.accept(null); return; }
        // Nothing from Samsung Health: Health Connect's own total, which leaves out doubles between apps.
        hc.aggregate(new AggregateRecordsRequest.Builder<Long>(range).addAggregationType(StepsRecord.STEPS_COUNT_TOTAL).build(), ex,
            new OutcomeReceiver<AggregateRecordsResponse<Long>, HealthConnectException>() {
                @Override public void onResult(AggregateRecordsResponse<Long> r) {
                    Long n = r.get(StepsRecord.STEPS_COUNT_TOTAL);
                    // No total when none of these apps is in Health Connect's list of sources.
                    done.accept(n == null ? any : new StepCount.Day(n.intValue(), any.activeMin));
                }
                @Override public void onError(HealthConnectException e) { failed(e); }
            });
    }
}
