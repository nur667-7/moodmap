package kz.moodmap.shared;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Лимит запросов по IP для эндпоинтов, которые ходят во внешние бесплатные сервисы (OSRM, Valhalla)
 * или считают подбор. Защищает и наш сервер, и публичные сервисы от злоупотреблений.
 */
@Component
public class ApiRateLimit extends OncePerRequestFilter {
    private final RateLimiter external;
    private final RateLimiter recommend;

    public ApiRateLimit(Clock clock) {
        this.external = new RateLimiter(60, Duration.ofMinutes(1), clock);
        this.recommend = new RateLimiter(120, Duration.ofMinutes(1), clock);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        String p = req.getRequestURI(), ip = req.getRemoteAddr();
        boolean ext = p.equals("/api/isochrone") || (p.startsWith("/api/places/") && p.endsWith("/route"));
        boolean ok = ext ? external.tryAcquire(ip) : !p.equals("/api/recommendations") || recommend.tryAcquire(ip);
        if (!ok) {
            res.setStatus(429);
            res.setHeader("Retry-After", "60");
            res.setContentType("application/problem+json");
            res.getWriter().write("{\"status\":429,\"code\":\"RATE_LIMITED\"}");
            return;
        }
        chain.doFilter(req, res);
    }
}
