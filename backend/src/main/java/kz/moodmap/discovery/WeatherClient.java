package kz.moodmap.discovery;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** Open-Meteo без ключа, кэш 30 минут. Сбой сети = null, подбор идёт без учёта погоды. */
@Component
public class WeatherClient {
    private static final Logger log = LoggerFactory.getLogger(WeatherClient.class);
    private static final Duration TTL = Duration.ofMinutes(30);
    private static final String URL = "https://api.open-meteo.com/v1/forecast?latitude=43.238&longitude=76.945"
            + "&current=temperature_2m,precipitation,weather_code&daily=sunset&forecast_days=1&timezone=auto";

    private final Clock clock;
    private final RestClient http;
    private Weather cached;
    private Instant fetchedAt = Instant.EPOCH;

    public WeatherClient(Clock clock, RestClient.Builder builder) {
        this.clock = clock;
        this.http = builder.clone().build();
    }

    public synchronized Weather current() {
        Instant now = clock.instant();
        if (now.isBefore(fetchedAt.plus(TTL))) return cached;
        fetchedAt = now; // при сбое не долбим API на каждый запрос
        try {
            Map<String, Object> body = http.get().uri(URL).retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {});
            @SuppressWarnings("unchecked")
            Map<String, Object> cur = (Map<String, Object>) body.get("current");
            double t = ((Number) cur.get("temperature_2m")).doubleValue();
            double p = ((Number) cur.get("precipitation")).doubleValue();
            int code = ((Number) cur.get("weather_code")).intValue();
            boolean wet = p > 0 || code >= 51; // морось и сильнее, снег, гроза
            String sunset = null;
            if (body.get("daily") instanceof Map<?, ?> daily && daily.get("sunset") instanceof java.util.List<?> l && !l.isEmpty())
                sunset = String.valueOf(l.get(0)).substring(11, 16); // "2026-12-18T17:21"
            cached = new Weather(t, wet, label(t, wet), sunset);
        } catch (Exception e) {
            log.warn("Погода недоступна: {}", e.toString());
            cached = null;
        }
        return cached;
    }

    private static String label(double t, boolean wet) {
        return Math.round(t) + " °C, " + (wet ? "осадки" : "без осадков"); // кэшируется, язык выбирает фронт
    }
}
