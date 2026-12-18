package kz.moodmap.community;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import kz.moodmap.catalog.PlaceCatalog;
import kz.moodmap.engagement.EngagementService;
import kz.moodmap.identity.AppUser;
import kz.moodmap.identity.UserRepo;
import kz.moodmap.shared.ApiException;
import kz.moodmap.shared.RateLimiter;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Отзывы (только после подтверждённого визита) и сообщения о неточностях. */
@Service
@Transactional
public class CommunityService {
    public static final Set<String> REPORT_TYPES = Set.of("HOURS", "CLOSED", "LOCATION", "PRICE", "PHOTO", "INFO", "REVIEW", "OTHER");

    public record ReviewDto(Long id, String author, int rating, String text, Instant date, boolean mine) {}
    public record Reviews(double average, int count, List<ReviewDto> items, boolean canReview) {}
    public record AdminReview(Long id, String slug, String author, int rating, String text, Instant date, boolean hidden) {}
    public record AdminReport(Long id, String slug, Long reviewId, String type, String comment, String status, Instant date) {}

    private final ReviewRepo reviews;
    private final ReportRepo reports;
    private final UserRepo users;
    private final PlaceCatalog catalog;
    private final EngagementService engagement;
    private final RateLimiter reportLimiter;

    CommunityService(ReviewRepo reviews, ReportRepo reports, UserRepo users, PlaceCatalog catalog,
                     EngagementService engagement, Clock clock) {
        this.reviews = reviews; this.reports = reports; this.users = users; this.catalog = catalog; this.engagement = engagement;
        this.reportLimiter = new RateLimiter(10, Duration.ofHours(1), clock);
    }

    private void place(String slug) {
        if (catalog.bySlug(slug).isEmpty()) throw new ApiException(HttpStatus.NOT_FOUND, "PLACE_NOT_FOUND");
    }

    /** Имя автора без фамилии и email: «Анна К.» → только имя и первая буква второго слова. */
    static String publicName(String name) {
        String[] p = name.trim().split("\\s+");
        return p.length > 1 && !p[1].isEmpty() ? p[0] + " " + p[1].charAt(0) + "." : p[0];
    }

    @Transactional(readOnly = true)
    public Reviews list(String slug, AppUser me) {
        place(slug);
        List<Review> rs = reviews.findBySlugAndHiddenFalseOrderByUpdatedAtDesc(slug);
        Map<Long, String> names = new java.util.HashMap<>();
        users.findAllById(rs.stream().map(r -> r.userId).toList()).forEach(u -> names.put(u.id, publicName(u.name)));
        List<ReviewDto> items = rs.stream().map(r -> new ReviewDto(r.id, names.getOrDefault(r.userId, "—"), r.rating, r.text,
                r.updatedAt, me != null && me.id.equals(r.userId))).toList();
        double avg = rs.stream().mapToInt(r -> r.rating).average().orElse(0);
        boolean can = me != null && engagement.visitedSlugs(me.id).contains(slug);
        return new Reviews(Math.round(avg * 10) / 10.0, rs.size(), items, can);
    }

    public void upsert(AppUser me, String slug, int rating, String text) {
        place(slug);
        if (!engagement.visitedSlugs(me.id).contains(slug)) throw new ApiException(HttpStatus.FORBIDDEN, "VISIT_REQUIRED");
        Review r = reviews.findByUserIdAndSlug(me.id, slug).orElseGet(() -> new Review(me.id, slug));
        r.rating = rating; r.text = text.trim(); r.updatedAt = Instant.now();
        reviews.save(r);
    }

    public void deleteOwn(AppUser me, String slug) {
        reviews.findByUserIdAndSlug(me.id, slug).ifPresent(reviews::delete);
    }

    public void report(String slug, Long reviewId, String type, String comment, AppUser me, String ip) {
        place(slug);
        if (!REPORT_TYPES.contains(type)) throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION");
        if (!reportLimiter.tryAcquire(ip)) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_REPORTS");
        PlaceReport r = new PlaceReport();
        r.slug = slug; r.reviewId = reviewId; r.type = type; r.comment = comment == null ? null : comment.trim();
        r.userId = me == null ? null : me.id;
        reports.save(r);
    }

    // ---------- модерация ----------
    @Transactional(readOnly = true)
    public List<AdminReview> adminReviews() {
        List<Review> rs = reviews.findTop100ByOrderByUpdatedAtDesc();
        Map<Long, String> names = new java.util.HashMap<>();
        users.findAllById(rs.stream().map(r -> r.userId).toList()).forEach(u -> names.put(u.id, u.name + " <" + u.email + ">"));
        return rs.stream().map(r -> new AdminReview(r.id, r.slug, names.get(r.userId), r.rating, r.text, r.updatedAt, r.hidden)).toList();
    }

    public void setHidden(Long id, boolean hidden) {
        Review r = reviews.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND"));
        r.hidden = hidden;
    }

    @Transactional(readOnly = true)
    public List<AdminReport> adminReports() {
        return reports.findTop200ByOrderByCreatedAtDesc().stream()
                .map(r -> new AdminReport(r.id, r.slug, r.reviewId, r.type, r.comment, r.status, r.createdAt)).toList();
    }

    public void resolve(Long id) {
        reports.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND")).status = "DONE";
    }

    public Map<String, Long> counts() {
        return Map.of("reviews", reviews.countByHiddenFalse(), "openReports", reports.countByStatus("OPEN"));
    }

    /** Удаление аккаунта: отзывы удаляются, сообщения о неточностях обезличиваются. */
    public void purge(Long userId) {
        reviews.deleteByUserId(userId);
        reports.findByUserId(userId).forEach(r -> r.userId = null);
    }

    public List<Map<String, Object>> export(Long userId) {
        return reviews.findByUserId(userId).stream()
                .<Map<String, Object>>map(r -> Map.of("place", r.slug, "rating", r.rating, "text", r.text, "updatedAt", r.updatedAt)).toList();
    }
}
