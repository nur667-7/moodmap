package kz.moodmap.shared;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Ответы с личными данными не кэшируются нигде; остальные страницы могут попадать в back/forward cache браузера. */
@Component
public class PrivateNoStore extends OncePerRequestFilter {
    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        String p = req.getRequestURI();
        if (p.startsWith("/api/me") || p.startsWith("/api/admin") || p.startsWith("/api/auth") || p.startsWith("/api/session")
                || p.startsWith("/api/visits") || p.startsWith("/api/recommendations"))
            res.setHeader("Cache-Control", "no-store");
        chain.doFilter(req, res);
    }
}
