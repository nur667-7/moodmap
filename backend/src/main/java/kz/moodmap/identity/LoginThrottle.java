package kz.moodmap.identity;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Защита от перебора паролей: не больше 5 неудачных попыток на пару (IP, email) за 15 минут.
 * Ограничение: память одного экземпляра; при нескольких экземплярах — Redis/Bucket4j.
 */
@Component
public class LoginThrottle {
    static final int MAX = 5;
    static final Duration WINDOW = Duration.ofMinutes(15);
    private final Map<String, Deque<Instant>> fails = new ConcurrentHashMap<>();
    private final Clock clock;

    public LoginThrottle(Clock clock) { this.clock = clock; }

    public boolean blocked(String key) {
        Deque<Instant> d = fails.get(key);
        if (d == null) return false;
        synchronized (d) {
            Instant edge = clock.instant().minus(WINDOW);
            while (!d.isEmpty() && d.peekFirst().isBefore(edge)) d.pollFirst();
            return d.size() >= MAX;
        }
    }

    public void fail(String key) {
        if (fails.size() > 50_000) fails.clear(); // грубая защита памяти от флуда уникальными ключами
        Deque<Instant> d = fails.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (d) { d.addLast(clock.instant()); }
    }

    public void success(String key) { fails.remove(key); }
}
