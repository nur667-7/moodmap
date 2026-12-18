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
 * Зона пешей доступности (изохрона) через публичный Valhalla FOSSGIS, профиль pedestrian.
 * Точка старта округляется до ~100 м: кэш эффективнее, точное положение не уходит наружу.
 */
@Component
public class IsochroneClient {
    private static final Logger log = LoggerFactory.getLogger(IsochroneClient.class);
    private final RestClient http;
    private final Map<String, List<double[]>> cache = new ConcurrentHashMap<>();

    public IsochroneClient(RestClient.Builder builder) {
        this.http = builder.clone().defaultHeader("User-Agent", "MoodMap/0.3").defaultHeader("Accept-Encoding", "identity").build();
    }

    public List<double[]> walk(double lat, double lng, int minutes) {
        String key = String.format(Locale.ROOT, "%.3f,%.3f,%d", lat, lng, minutes);
        if (cache.size() > 2000) cache.clear();
        return cache.computeIfAbsent(key, k -> fetch(Double.parseDouble(k.split(",")[0]), Double.parseDouble(k.split(",")[1]), minutes));
    }

    @SuppressWarnings("unchecked")
    private List<double[]> fetch(double lat, double lng, int minutes) {
        String q = String.format(Locale.ROOT,
                "{\"locations\":[{\"lat\":%.5f,\"lon\":%.5f}],\"costing\":\"pedestrian\",\"contours\":[{\"time\":%d}],\"polygons\":true,\"denoise\":0.5,\"generalize\":40}",
                lat, lng, minutes);
        try {
            Map<String, Object> body = http.get().uri("https://valhalla1.openstreetmap.de/isochrone?json={q}", q)
                    .retrieve().body(new ParameterizedTypeReference<Map<String, Object>>() {});
            Map<String, Object> geom = (Map<String, Object>) ((Map<String, Object>) ((List<?>) body.get("features")).get(0)).get("geometry");
            List<?> coords = (List<?>) geom.get("coordinates");
            List<?> ring = "MultiPolygon".equals(geom.get("type")) ? (List<?>) ((List<?>) coords.get(0)).get(0) : (List<?>) coords.get(0);
            List<double[]> out = new ArrayList<>();
            for (Object o : ring) {
                List<Number> p = (List<Number>) o;
                out.add(new double[]{p.get(1).doubleValue(), p.get(0).doubleValue()});
            }
            return out;
        } catch (Exception e) {
            log.warn("Изохрона недоступна: {}", e.toString());
            return null;
        }
    }
}
