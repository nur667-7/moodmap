package kz.moodmap.engagement;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;

/** Недельная серия (пн–вс). Чистая функция. */
public final class StreakCalculator {
    private StreakCalculator() {}

    public record State(int current, int longest, LocalDate lastWeek) {}

    public static LocalDate weekStart(LocalDate d) {
        return d.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    public static State onActivity(State s, LocalDate today) {
        LocalDate w = weekStart(today);
        int cur = s.current();
        if (w.equals(s.lastWeek())) return s;
        if (s.lastWeek() != null && w.minusWeeks(1).equals(s.lastWeek())) cur++;
        else cur = 1;
        return new State(cur, Math.max(s.longest(), cur), w);
    }

    /** Серия, видимая пользователю сейчас: если пропущена целая неделя, она уже сброшена. */
    public static int currentAt(State s, LocalDate today) {
        if (s.lastWeek() == null) return 0;
        return weekStart(today).minusWeeks(1).compareTo(s.lastWeek()) <= 0 ? s.current() : 0;
    }
}
