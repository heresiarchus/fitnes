package app.fitnes.journal;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/** The same days are counted by the app in src/lib/widget.test.ts: both must get the same numbers. */
public class StepCountTest {
    @Test
    public void countsLikeTheApp() throws Exception {
        JSONArray cases;
        try (InputStream in = getClass().getResourceAsStream("/step-days.json")) { cases = new JSONArray(new String(in.readAllBytes(), StandardCharsets.UTF_8)); }
        for (int i = 0; i < cases.length(); i++) {
            JSONObject c = cases.getJSONObject(i);
            List<StepCount.Rec> recs = new ArrayList<>();
            JSONArray r = c.getJSONArray("records");
            for (int k = 0; k < r.length(); k++) {
                JSONObject x = r.getJSONObject(k);
                recs.add(new StepCount.Rec(x.getString("sourceName"), x.optString("deviceType", "unknown").hashCode(),
                    Instant.parse(x.getString("startDate")).toEpochMilli(), Instant.parse(x.getString("endDate")).toEpochMilli(), x.getLong("value")));
            }
            StepCount.Day day = StepCount.of(recs, c.getBoolean("anySource"));
            String name = c.getString("name");
            if (c.isNull("steps")) { assertNull(name, day); continue; }
            assertEquals(name, c.getInt("steps"), day.steps);
            assertEquals(name, c.getInt("activeMin"), day.activeMin);
        }
    }
}
