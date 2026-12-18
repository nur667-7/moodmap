package kz.moodmap.analytics;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/** Сводка для админ-панели: просмотры по дням и популярные страницы. */
@Component
public class Stats {
    public record Day(LocalDate day, long views) {}
    public record Top(String path, long views) {}
    public record Summary(long total, List<Day> byDay, List<Top> top) {}

    private final AnalyticsService svc;

    Stats(AnalyticsService svc) { this.svc = svc; }

    public Summary last(int days) {
        List<PageView> pv = svc.since(days);
        Map<LocalDate, Long> perDay = new TreeMap<>();
        for (int i = days - 1; i >= 0; i--) perDay.put(LocalDate.now(kz.moodmap.shared.ClockConfig.ALMATY).minusDays(i), 0L);
        pv.forEach(v -> perDay.merge(v.day, v.views, Long::sum));
        Map<String, Long> perPath = pv.stream().collect(Collectors.groupingBy(v -> v.path, LinkedHashMap::new, Collectors.summingLong(v -> v.views)));
        List<Top> top = perPath.entrySet().stream().sorted(Map.Entry.<String, Long>comparingByValue(Comparator.reverseOrder()))
                .limit(15).map(e -> new Top(e.getKey(), e.getValue())).toList();
        return new Summary(pv.stream().mapToLong(v -> v.views).sum(),
                perDay.entrySet().stream().map(e -> new Day(e.getKey(), e.getValue())).toList(), top);
    }
}
