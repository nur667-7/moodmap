package kz.moodmap.shared;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/**
 * Ошибки JavaScript из браузеров пишутся в лог сервера (аналог Sentry без внешнего сервиса).
 * Хранится только сообщение, начало стека и путь страницы; IP и данные пользователя не пишутся.
 */
@RestController
@RequestMapping("/api/client-errors")
class ClientErrors {
    record Report(@NotBlank @Size(max = 300) String message, @Size(max = 2000) String stack, @Size(max = 200) String path) {}

    private static final Logger log = LoggerFactory.getLogger("client-errors");
    private final RateLimiter limiter;

    ClientErrors(Clock clock) { this.limiter = new RateLimiter(20, Duration.ofHours(1), clock); }

    @PostMapping @ResponseStatus(HttpStatus.NO_CONTENT)
    void report(@Valid @RequestBody Report r, HttpServletRequest req) {
        if (!limiter.tryAcquire(req.getRemoteAddr())) return;
        String stack = r.stack() == null ? "" : r.stack().replaceAll("[\\r\\n]+", " | ");
        log.warn("JS error on {}: {} :: {}", clean(r.path()), clean(r.message()), clean(stack.length() > 600 ? stack.substring(0, 600) : stack));
    }

    /** Убираем управляющие символы: в лог не должно попасть ничего, что подделает соседние строки. */
    private static String clean(String s) { return s == null ? "" : s.replaceAll("\\p{Cntrl}", " "); }
}
