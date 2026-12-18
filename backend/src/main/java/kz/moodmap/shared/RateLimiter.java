package kz.moodmap.shared;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Скользящее окно в памяти: не больше max событий на ключ за период. Один экземпляр сервиса. */
public class RateLimiter {
    private final int max;
    private final Duration window;
    private final Clock clock;
    private final Map<String, Deque<Instant>> hits = new ConcurrentHashMap<>();

    public RateLimiter(int max, Duration window, Clock clock) {
        this.max = max; this.window = window; this.clock = clock;
    }

    /** true — событие разрешено и учтено; false — лимит исчерпан. */
    public boolean tryAcquire(String key) {
        if (hits.size() > 50_000) hits.clear();
        Deque<Instant> d = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (d) {
            Instant edge = clock.instant().minus(window);
            while (!d.isEmpty() && d.peekFirst().isBefore(edge)) d.pollFirst();
            if (d.size() >= max) return false;
            d.addLast(clock.instant());
            return true;
        }
    }
}
