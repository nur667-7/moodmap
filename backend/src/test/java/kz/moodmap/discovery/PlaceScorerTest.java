package kz.moodmap.discovery;

import static org.junit.jupiter.api.Assertions.*;

import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import kz.moodmap.catalog.Place;
import org.junit.jupiter.api.Test;

class PlaceScorerTest {
    static Place place(String opens, String closes, Map<String, Double> moods) {
        return new Place("p", "P", "", "", "d", 43.25, 76.95, "cafe", 1000, 1, 60, false,
                List.of("evening"), moods, opens, closes, "q", "curated", null, null, null, false, null, null, null, null, null);
    }

    @Test
    void openAfterMidnight() {
        Place bar = place("12:00", "02:00", Map.of());
        assertEquals(180, bar.minutesOpenFrom(LocalTime.of(23, 0)));
        assertEquals(60, bar.minutesOpenFrom(LocalTime.of(1, 0)));
        assertEquals(0, bar.minutesOpenFrom(LocalTime.of(5, 0)));
    }

    @Test
    void moodMatchRaisesScore() {
        var ctx = new PlaceScorer.Ctx(43.25, 76.95, 3000, "QUIET", LocalDateTime.of(2026, 12, 18, 19, 0), null, Set.of());
        var quiet = PlaceScorer.score(place("09:00", "22:00", Map.of("QUIET", 1.0)), ctx);
        var other = PlaceScorer.score(place("09:00", "22:00", Map.of("ADVENTUROUS", 1.0)), ctx);
        assertTrue(quiet.score() > other.score());
    }

    @Test
    void visitedPlaceLosesNovelty() {
        var fresh = new PlaceScorer.Ctx(43.25, 76.95, 3000, null, LocalDateTime.of(2026, 12, 18, 19, 0), null, Set.of());
        var seen = new PlaceScorer.Ctx(43.25, 76.95, 3000, null, LocalDateTime.of(2026, 12, 18, 19, 0), null, Set.of("p"));
        var p = place("09:00", "22:00", Map.of());
        assertTrue(PlaceScorer.score(p, fresh).score() > PlaceScorer.score(p, seen).score());
    }
}
