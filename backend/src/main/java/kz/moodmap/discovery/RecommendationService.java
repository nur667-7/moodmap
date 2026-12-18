package kz.moodmap.discovery;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import kz.moodmap.catalog.Place;
import kz.moodmap.catalog.PlaceCatalog;
import org.springframework.stereotype.Service;

@Service
public class RecommendationService {
    public record Request(String mood, int timeBudget, Integer budget, double lat, double lng, List<String> visited) {}

    public record Item(Place place, int distanceM, int walkMin, List<String> reasons, Integer openMinutes) {}

    public record Result(List<Item> items, List<String> relaxed, Weather weather) {}

    private static final int[] BUDGET_STEPS = {0, 3000, 7000};

    private final PlaceCatalog catalog;
    private final WeatherClient weatherClient;
    private final Clock clock;

    public RecommendationService(PlaceCatalog catalog, WeatherClient weatherClient, Clock clock) {
        this.catalog = catalog;
        this.weatherClient = weatherClient;
        this.clock = clock;
    }

    static double baseRadiusM(int timeBudget) {
        return switch (timeBudget) {
            case 30 -> 1500;
            case 60 -> 3000;
            case 120 -> 6000;
            default -> 0; // весь день: без ограничения
        };
    }

    public Result recommend(Request req) {
        LocalDateTime now = LocalDateTime.now(clock);
        Weather weather = weatherClient.current();
        Set<String> visited = req.visited() == null ? Set.of() : new HashSet<>(req.visited());
        List<String> relaxed = new ArrayList<>();

        double radius = baseRadiusM(req.timeBudget());
        Integer budget = req.budget();
        String mood = req.mood();

        List<Item> picked = List.of();
        for (int level = 0; level <= 3; level++) {
            if (level == 1 && radius > 0) { radius *= 2; relaxed.add("Рядом мало вариантов, расширили радиус"); }
            if (level == 2 && budget != null) {
                int next = nextBudget(budget);
                if (next != budget) { budget = next < 0 ? null : next; relaxed.add("Подняли бюджет на ступень"); }
            }
            if (level == 3 && mood != null) { mood = null; relaxed.add("Мест с этим настроением мало, показаны другие"); }
            picked = pick(req, mood, radius, budget, now, weather, visited);
            if (picked.size() >= 3) break;
        }
        return new Result(picked, relaxed, weather);
    }

    private static int nextBudget(int b) {
        for (int s : BUDGET_STEPS) if (s > b) return s;
        return -1; // выше ступеней нет: снять ограничение
    }

    private List<Item> pick(Request req, String mood, double radius, Integer budget, LocalDateTime now,
                            Weather weather, Set<String> visited) {
        var ctx = new PlaceScorer.Ctx(req.lat(), req.lng(), radius, mood, now, weather, visited);
        boolean bad = weather != null && weather.badForOutdoor();
        int need = req.timeBudget() == 0 ? 0 : req.timeBudget();

        List<PlaceScorer.Scored> ranked = catalog.all().stream()
                .filter(p -> budget == null || p.avgCheckKzt() <= budget)
                .filter(p -> !(bad && p.outdoor()))
                .filter(p -> mood == null || p.moods().getOrDefault(mood, 0.0) > 0)
                .filter(p -> {
                    Integer left = p.minutesOpenAt(now);
                    return left == null || left >= Math.min(need == 0 ? 60 : need, p.typicalDurationMin());
                })
                .map(p -> PlaceScorer.score(p, ctx))
                .filter(s -> radius <= 0 || s.distanceM() <= radius)
                .sorted(Comparator.comparingDouble(PlaceScorer.Scored::score).reversed())
                .toList();

        // разные категории: не три кофейни подряд
        List<PlaceScorer.Scored> top = new ArrayList<>();
        Set<String> cats = new HashSet<>();
        for (var s : ranked) {
            if (top.size() == 3) break;
            if (cats.add(s.place().category())) top.add(s);
        }
        for (var s : ranked) { // добираем, если категорий не хватило
            if (top.size() == 3) break;
            if (!top.contains(s)) top.add(s);
        }
        return top.stream().map(s -> toItem(s, now, mood, visited)).toList();
    }

    private Item toItem(PlaceScorer.Scored s, LocalDateTime now, String mood, Set<String> visited) {
        Place p = s.place();
        int dist = (int) Math.round(s.distanceM());
        List<String> reasons = new ArrayList<>();
        if (mood != null && p.moods().getOrDefault(mood, 0.0) >= 1) reasons.add(Moods.label(mood));
        reasons.add(dist < 1000 ? dist + " м по прямой" : String.format("%.1f км по прямой", dist / 1000.0));
        Integer left = p.minutesOpenAt(now);
        if (left == null) reasons.add("часы не уточнены");
        else if (left >= 24 * 60) reasons.add("круглосуточно");
        else reasons.add("открыто до " + now.plusMinutes(left).toLocalTime().toString().substring(0, 5));
        if (p.dgis() != null && p.dgis().rating() != null && p.dgis().rating() >= 4.5
                && p.dgis().reviewCount() != null && p.dgis().reviewCount() >= 50)
            reasons.add(String.format("рейтинг %.1f в 2GIS", p.dgis().rating()).replace('.', ','));
        reasons.add(p.avgCheckKzt() == 0 ? "бесплатно" : "~" + p.avgCheckKzt() + " ₸");
        if (!visited.contains(p.slug())) reasons.add("новое для вас");
        // 2–4 причины, как в продукте: ограничим до 4 самых информативных
        List<String> shown = reasons.size() > 4 ? reasons.subList(0, 4) : reasons;
        int walk = (int) Math.round(dist / 1000.0 * 15);
        return new Item(p, dist, walk, shown, left);
    }
}
