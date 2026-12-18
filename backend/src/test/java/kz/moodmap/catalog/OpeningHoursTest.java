package kz.moodmap.catalog;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class OpeningHoursTest {
    // 2026-12-14 — понедельник
    static LocalDateTime at(int day, int h, int m) { return LocalDateTime.of(2026, 12, 14 + day, h, m); }

    @Test void lunchBreakAndDayOff() {
        var w = Map.of("Mon", List.of(List.of("09:00", "15:00"), List.of("15:30", "18:00")));
        assertEquals(60, OpeningHours.minutesLeft(w, at(0, 14, 0)));
        assertEquals(0, OpeningHours.minutesLeft(w, at(0, 15, 10)));   // перерыв
        assertEquals(150, OpeningHours.minutesLeft(w, at(0, 15, 30)));
        assertEquals(0, OpeningHours.minutesLeft(w, at(1, 12, 0)));    // вторник выходной
    }

    @Test void afterMidnight() {
        var w = Map.of("Fri", List.of(List.of("18:00", "02:00")));
        assertEquals(180, OpeningHours.minutesLeft(w, at(4, 23, 0)));  // пятница 23:00
        assertEquals(60, OpeningHours.minutesLeft(w, at(5, 1, 0)));    // суббота 01:00, хвост пятницы
        assertEquals(0, OpeningHours.minutesLeft(w, at(5, 3, 0)));
    }

    @Test void untilMidnightContinuesNextDay() {
        var w = Map.of("Sun", List.of(List.of("10:00", "24:00")), "Mon", List.of(List.of("00:00", "01:00")));
        assertEquals(120, OpeningHours.minutesLeft(w, at(6, 23, 0)));  // воскресенье 23:00 → до 01:00 пн
    }
}
