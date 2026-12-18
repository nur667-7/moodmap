package kz.moodmap.discovery;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Пешеходный маршрут через публичный OSRM FOSSGIS (routing.openstreetmap.de, профиль foot).
 * Ограничение: кэш в памяти без вытеснения, ~1000 маршрутов; при росте нагрузки — Caffeine или свой OSRM.
 */
@Component
public class RouteClient {
    public record Route(int distanceM, int durationMin, List<double[]> line) {}

    private static final Logger log = LoggerFactory.getLogger(RouteClient.class);
    private final RestClient http;
    private final Map<String, Route> cache = new ConcurrentHashMap<>();

    /** Builder из автоконфигурации Boot: в нём зарегистрирован JSON-конвертер (Jackson 3). */
    public RouteClient(RestClient.Builder builder) {
        this.http = builder.clone().defaultHeader("User-Agent", "MoodMap-portfolio/0.2")
                .defaultHeader("Accept-Encoding", "identity") // FOSSGIS шлёт deflate, который JDK-клиент не распаковывает
                .build();
    }

    /** Координаты старта округляются до ~10 м: и кэш работает, и точное положение пользователя не уходит наружу. */
    public Route walk(double fromLat, double fromLng, double toLat, double toLng) {
        String from = String.format(Locale.ROOT, "%.4f,%.4f", fromLng, fromLat);
        String to = String.format(Locale.ROOT, "%.5f,%.5f", toLng, toLat);
        String key = from + ";" + to;
        if (cache.size() > 1000) cache.clear();
        return cache.computeIfAbsent(key, k -> fetch(k));
    }

    @SuppressWarnings("unchecked")
    private Route fetch(String coords) {
        try {
            Map<String, Object> body = http.get()
                    .uri("https://routing.openstreetmap.de/routed-foot/route/v1/driving/" + coords + "?overview=simplified&geometries=geojson")
                    .retrieve().body(new ParameterizedTypeReference<Map<String, Object>>() {});
            Map<String, Object> r = ((List<Map<String, Object>>) body.get("routes")).get(0);
            List<List<Number>> pts = (List<List<Number>>) ((Map<String, Object>) r.get("geometry")).get("coordinates");
            List<double[]> line = new ArrayList<>();
            for (List<Number> p : pts) line.add(new double[]{p.get(1).doubleValue(), p.get(0).doubleValue()});
            double dist = ((Number) r.get("distance")).doubleValue();
            // OSRM foot считает ~5 км/ч; округляем вверх до минуты
            int min = (int) Math.ceil(((Number) r.get("duration")).doubleValue() / 60);
            return new Route((int) Math.round(dist), Math.max(min, 1), line);
        } catch (Exception e) {
            log.warn("Маршрут недоступен: {}", e.toString());
            return null; // computeIfAbsent не кэширует null: следующий запрос попробует снова
        }
    }
}
