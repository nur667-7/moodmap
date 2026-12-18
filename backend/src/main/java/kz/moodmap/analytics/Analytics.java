package kz.moodmap.analytics;

import jakarta.persistence.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * Собственная статистика посещаемости без cookies и персональных данных:
 * храним только счётчик просмотров на (день, путь). IP, User-Agent и идентификаторы не сохраняются.
 * Do Not Track и Global Privacy Control уважаются.
 */
@Entity @Table(name = "page_views", uniqueConstraints = @UniqueConstraint(columnNames = {"view_day", "path"}))
class PageView {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Column(name = "view_day", nullable = false) LocalDate day;
    @Column(nullable = false, length = 120) String path;
    long views;
    protected PageView() {}
    PageView(LocalDate day, String path) { this.day = day; this.path = path; }
}

interface PageViewRepo extends JpaRepository<PageView, Long> {
    Optional<PageView> findByDayAndPath(LocalDate day, String path);
    List<PageView> findByDayGreaterThanEqual(LocalDate from);
}

@Service
class AnalyticsService {
    /** Только пути приложения; всё остальное (включая подбор произвольных строк) отбрасываем. */
    static final Pattern ALLOWED = Pattern.compile("^/(|welcome|help|explore|plan|collections|saved|me|settings|login|register|forgot|reset|privacy|terms|about|admin|place/[a-z0-9-]{1,80})$");
    static final Pattern BOT = Pattern.compile("(?i)bot|crawl|spider|slurp|headless|lighthouse|preview");

    private final PageViewRepo repo;
    private final Clock clock;

    AnalyticsService(PageViewRepo repo, Clock clock) { this.repo = repo; this.clock = clock; }

    @Transactional
    void hit(String path) {
        LocalDate d = LocalDate.now(clock);
        PageView v = repo.findByDayAndPath(d, path).orElseGet(() -> repo.save(new PageView(d, path)));
        v.views++;
    }

    @Transactional(readOnly = true)
    List<PageView> since(int days) { return repo.findByDayGreaterThanEqual(LocalDate.now(clock).minusDays(days - 1L)); }
}

@RestController
@RequestMapping("/api")
class AnalyticsController {
    record Event(@NotBlank @Size(max = 200) String path) {}

    private final AnalyticsService svc;

    AnalyticsController(AnalyticsService svc) { this.svc = svc; }

    @PostMapping("/events")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void event(@Valid @RequestBody Event e, HttpServletRequest req) {
        if ("1".equals(req.getHeader("DNT")) || "1".equals(req.getHeader("Sec-GPC"))) return;
        String ua = req.getHeader("User-Agent");
        if (ua == null || AnalyticsService.BOT.matcher(ua).find()) return;
        String path = e.path().split("[?#]")[0];
        if (path.length() > 1 && path.endsWith("/")) path = path.substring(0, path.length() - 1);
        if (AnalyticsService.ALLOWED.matcher(path).matches()) svc.hit(path);
    }
}
