package kz.moodmap.catalog;

import java.time.DayOfWeek;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * Часы работы. Чистая функция без Spring.
 * Недельное расписание 2GIS: {"Mon": [["09:00","15:00"],["15:30","18:00"]], ...}; нет дня = выходной;
 * "24:00" = до полуночи; to < from = работа после полуночи.
 */
public final class OpeningHours {
    private OpeningHours() {}

    private static final String[] DAYS = {"Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"};

    static int min(String hhmm) { return Integer.parseInt(hhmm.substring(0, 2)) * 60 + Integer.parseInt(hhmm.substring(3, 5)); }

    static String key(DayOfWeek d) { return DAYS[d.getValue() - 1]; }

    /** Минут до закрытия; 0 = закрыто сейчас. */
    public static int minutesLeft(Map<String, List<List<String>>> week, LocalDateTime at) {
        int now = at.getHour() * 60 + at.getMinute();
        // хвост вчерашнего интервала, перешедшего через полночь
        for (List<String> iv : week.getOrDefault(key(at.getDayOfWeek().minus(1)), List.of())) {
            int f = min(iv.get(0)), t = min(iv.get(1));
            if (t < f && now < t) return t - now;
        }
        for (List<String> iv : week.getOrDefault(key(at.getDayOfWeek()), List.of())) {
            int f = min(iv.get(0)), t = min(iv.get(1));
            if (t <= f) t += 24 * 60; // через полночь
            if (now >= f && now < t) {
                int left = t - now;
                if (t == 24 * 60) { // работает до 24:00 — может продолжиться завтра с 00:00
                    for (List<String> nx : week.getOrDefault(key(at.getDayOfWeek().plus(1)), List.of()))
                        if (min(nx.get(0)) == 0) left += min(nx.get(1)) == 24 * 60 ? 24 * 60 : min(nx.get(1));
                }
                return left;
            }
        }
        return 0;
    }
}
