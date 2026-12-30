package app.fitnes.journal;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.health.connect.client.HealthConnectClient;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Function;

import app.capgo.plugin.health.HealthDataType;
import app.capgo.plugin.health.HealthManager;
import kotlin.ResultKt;
import kotlin.coroutines.Continuation;
import kotlin.coroutines.CoroutineContext;
import kotlin.coroutines.EmptyCoroutineContext;
import kotlin.coroutines.intrinsics.IntrinsicsKt;

/**
 * The health plugin's reading for a page without a screen: the plugin itself needs the app's
 * window, but the part that reads doesn't, so the answers are exactly the same (HealthPlugin.kt).
 */
final class HealthCalls {
    interface Done {
        void ok(Object value);
        void fail(String why);
    }

    static final String[] METHODS = {"checkAuthorization", "readSamples", "queryAggregated", "queryWorkouts"};

    private final Context ctx;
    private final HealthManager manager = new HealthManager();
    private final ExecutorService ex = Executors.newSingleThreadExecutor();

    HealthCalls(Context ctx) { this.ctx = ctx; }

    void close() { ex.shutdownNow(); }

    void call(String method, JSONObject o, Done done) {
        ex.execute(() -> {
            try {
                run(HealthConnectClient.getOrCreate(ctx), method, o, done);
            } catch (Exception e) {
                done.fail(why(e));
            }
        });
    }

    private void run(HealthConnectClient hc, String method, JSONObject o, Done done) throws JSONException {
        if ("checkAuthorization".equals(method)) {
            List<HealthDataType> types = new ArrayList<>();
            boolean workouts = false;
            JSONArray read = o.optJSONArray("read");
            for (int i = 0; read != null && i < read.length(); i++) {
                if ("workouts".equals(read.getString(i))) workouts = true; else types.add(type(read.getString(i)));
            }
            Continuation<Object> then = then(done, (r) -> r);
            started(manager.authorizationStatus(hc, types, new ArrayList<>(), workouts, o.optBoolean("requestHistoryAccess"), then), then);
            return;
        }
        Instant from = time(o, "startDate", Instant.now().minus(Duration.ofDays(1))), to = time(o, "endDate", Instant.now());
        int limit = Math.max(0, o.optInt("limit", 100));
        boolean ascending = o.optBoolean("ascending");
        switch (method) {
            case "readSamples": {
                Continuation<Object> then = then(done, (r) -> samples(r));
                started(manager.readSamples(hc, type(o.getString("dataType")), from, to, limit, ascending, then), then);
                break;
            }
            case "queryAggregated": {
                List<String> how = new ArrayList<>();
                JSONArray many = o.optJSONArray("aggregation");
                for (int i = 0; many != null && i < many.length(); i++) how.add(many.getString(i));
                if (many == null) how.add(o.optString("aggregation", "sum"));
                Continuation<Object> then = then(done, (r) -> r);
                started(manager.queryAggregated(hc, type(o.getString("dataType")), from, to, o.optString("bucket", "day"), how, then), then);
                break;
            }
            case "queryWorkouts": {
                Continuation<Object> then = then(done, (r) -> r);
                started(manager.queryWorkouts(hc, text(o, "workoutType"), from, to, limit, ascending, text(o, "anchor"), then), then);
                break;
            }
            default:
                done.fail("not available without the screen: " + method);
        }
    }

    private static JSONObject samples(Object list) {
        try { return new JSONObject().put("samples", list); } catch (JSONException e) { throw new IllegalStateException(e); }
    }

    private static HealthDataType type(String id) {
        HealthDataType t = HealthDataType.Companion.from(id);
        if (t == null) throw new IllegalArgumentException("Unsupported data type: " + id);
        return t;
    }

    private static Instant time(JSONObject o, String key, Instant other) {
        String s = text(o, key);
        return s == null ? other : Instant.parse(s);
    }

    @Nullable
    private static String text(JSONObject o, String key) { return o.isNull(key) ? null : o.optString(key, null); }

    private static String why(Throwable e) { return e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage(); }

    /** A Kotlin function that waits either answers at once or later, through `then`. */
    private static void started(Object r, Continuation<Object> then) {
        if (r != IntrinsicsKt.getCOROUTINE_SUSPENDED()) then.resumeWith(r);
    }

    private static Continuation<Object> then(Done done, Function<Object, Object> shape) {
        return new Continuation<Object>() {
            @NonNull @Override public CoroutineContext getContext() { return EmptyCoroutineContext.INSTANCE; }
            @Override public void resumeWith(@NonNull Object r) {
                Object value;
                try {
                    ResultKt.throwOnFailure(r);
                    value = shape.apply(r);
                } catch (Throwable e) {
                    done.fail(why(e));
                    return;
                }
                done.ok(value);
            }
        };
    }
}
