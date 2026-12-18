package kz.moodmap.engagement;

import static org.junit.jupiter.api.Assertions.*;

import java.time.Instant;
import java.time.LocalDate;
import kz.moodmap.shared.ApiException;
import org.junit.jupiter.api.Test;

class RulesTest {
    static final StreakCalculator.State NONE = new StreakCalculator.State(0, 0, null);

    @Test void levels() {
        assertEquals(1, Levels.of(99)); assertEquals(2, Levels.of(100));
        assertEquals(3, Levels.of(300)); assertEquals(5, Levels.of(1000));
    }

    @Test void streakGrowsAcrossWeeksAndResets() {
        var s = StreakCalculator.onActivity(NONE, LocalDate.of(2026, 12, 14));       // пн
        assertEquals(1, s.current());
        assertSame(s, StreakCalculator.onActivity(s, LocalDate.of(2026, 12, 20)));   // та же неделя (вс)
        s = StreakCalculator.onActivity(s, LocalDate.of(2026, 12, 21));              // следующая неделя
        assertEquals(2, s.current());
        s = StreakCalculator.onActivity(s, LocalDate.of(2027, 1, 11));               // пропуск, смена года
        assertEquals(1, s.current()); assertEquals(2, s.longest());
    }

    @Test void streakAcrossNewYear() {
        var s = StreakCalculator.onActivity(NONE, LocalDate.of(2026, 12, 31));
        s = StreakCalculator.onActivity(s, LocalDate.of(2027, 1, 5));
        assertEquals(2, s.current());
    }

    @Test void streakShownAsZeroAfterMissedWeek() {
        var s = StreakCalculator.onActivity(NONE, LocalDate.of(2026, 12, 14));
        assertEquals(1, StreakCalculator.currentAt(s, LocalDate.of(2026, 12, 23)));
        assertEquals(0, StreakCalculator.currentAt(s, LocalDate.of(2026, 12, 30)));
    }

    private String code(Runnable r) { return assertThrows(ApiException.class, r::run).code(); }

    @Test void checkInRules() {
        Instant now = Instant.parse("2026-12-18T10:00:00Z");
        assertEquals("LOW_ACCURACY", code(() -> CheckInValidator.validate(150, 10, null, 0, null, 0, 0, 0, now)));
        assertEquals("TOO_FAR", code(() -> CheckInValidator.validate(20, 400, null, 0, null, 0, 0, 0, now)));
        assertEquals("ALREADY_CHECKED_IN", code(() -> CheckInValidator.validate(20, 10, now.minusSeconds(3600), 0, null, 0, 0, 0, now)));
        assertEquals("DAILY_LIMIT", code(() -> CheckInValidator.validate(20, 10, null, 6, null, 0, 0, 0, now)));
        var last = new CheckInValidator.Last(now.minusSeconds(600), 0, 0); // 10 минут назад, 100 км
        assertEquals("IMPOSSIBLE_SPEED", code(() -> CheckInValidator.validate(20, 10, null, 1, last, 0, 0, 100, now)));
        assertDoesNotThrow(() -> CheckInValidator.validate(20, 10, now.minusSeconds(90000), 1, last, 0, 0, 1, now));
    }
}
