package kz.moodmap.discovery;

import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import kz.moodmap.catalog.Place;
import kz.moodmap.shared.Geo;

/** Чистая функция без Spring: скоринг 0..1 из docs/01-product.md §3. */
public final class PlaceScorer {
    private PlaceScorer() {}

    public record Ctx(double lat, double lng, double radiusM, String mood, LocalDateTime now,
                      Weather weather, Set<String> visited) {}

    public record Scored(Place place, double score, double distanceM, Map<String, Double> parts) {}

    public static String slot(LocalTime t) {
        int h = t.getHour();
        if (h >= 5 && h < 12) return "morning";
        if (h >= 12 && h < 17) return "day";
        if (h >= 17 && h < 22) return "evening";
        return "night";
    }

    /** Рейтинг 2GIS с поправкой на число оценок: 4.9 при 40 тыс. оценок весомее 5.0 при трёх. Без данных = 0.3. */
    public static double popularity(Place p) {
        if (p.dgis() == null || p.dgis().rating() == null) return 0.3;
        double r = Math.max(0, Math.min(1, (p.dgis().rating() - 3.5) / 1.5));
        int n = p.dgis().reviewCount() == null ? 0 : p.dgis().reviewCount();
        return r * Math.min(1, Math.log10(n + 1) / 4);
    }

    public static Scored score(Place p, Ctx c) {
        double dist = Geo.haversineM(c.lat(), c.lng(), p.lat(), p.lng());
        double editorial = c.mood() == null ? 0.5 : p.moods().getOrDefault(c.mood(), 0.0);
        // без голосов пользователей (их пока нет) сглаживание сводится к редакторской оценке
        double moodMatch = c.mood() == null ? 0.5 : editorial;
        double proximity = c.radiusM() <= 0 ? 0.5 : Math.max(0, 1 - dist / c.radiusM());
        double novelty = c.visited().contains(p.slug()) ? 0 : 1;
        boolean bad = c.weather() != null && c.weather().badForOutdoor();
        double weatherFit = c.weather() == null ? 0.5 : (p.outdoor() != bad ? 1 : 0.5);
        double timeFit = p.bestTimes().contains(slot(c.now().toLocalTime())) ? 1 : 0.3;
        double popularity = popularity(p);

        Map<String, Double> parts = new LinkedHashMap<>();
        parts.put("mood", 0.40 * moodMatch);
        parts.put("proximity", 0.20 * proximity);
        parts.put("novelty", 0.15 * novelty);
        parts.put("weather", 0.10 * weatherFit);
        parts.put("time", 0.10 * timeFit);
        parts.put("popularity", 0.05 * popularity);
        double total = parts.values().stream().mapToDouble(Double::doubleValue).sum();
        return new Scored(p, total, dist, parts);
    }
}
