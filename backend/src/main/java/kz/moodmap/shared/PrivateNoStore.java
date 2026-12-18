package kz.moodmap.shared;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Политика кэширования: личные ответы API не кэшируются, файлы сборки с хешем кэшируются навсегда. */
@Component
public class PrivateNoStore extends OncePerRequestFilter {
    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws ServletException, IOException {
        String p = req.getRequestURI();
        if (p.startsWith("/api/me") || p.startsWith("/api/admin") || p.startsWith("/api/auth") || p.startsWith("/api/session")
                || p.startsWith("/api/visits") || p.startsWith("/api/recommendations"))
            res.setHeader("Cache-Control", "no-store");
        else if (p.startsWith("/assets/"))
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable"); // имена файлов содержат хеш
        else if (p.startsWith("/landing/") || p.endsWith(".png") || p.endsWith(".svg"))
            res.setHeader("Cache-Control", "public, max-age=86400");
        chain.doFilter(req, res);
    }
}
