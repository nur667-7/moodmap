package kz.moodmap.admin;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import kz.moodmap.analytics.Stats;
import kz.moodmap.community.CommunityService;
import kz.moodmap.identity.CurrentUser;
import kz.moodmap.identity.UserRepo;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/** Админ-панель: статистика, модерация отзывов, сообщения о неточностях. Доступ — ADMIN_EMAILS. */
@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final CurrentUser current;
    private final CommunityService community;
    private final Stats stats;
    private final UserRepo users;
    private final kz.moodmap.community.Feedback feedback;

    public AdminController(CurrentUser current, CommunityService community, Stats stats, UserRepo users,
                           kz.moodmap.community.Feedback feedback) {
        this.feedback = feedback;
        this.current = current; this.community = community; this.stats = stats; this.users = users;
    }

    @GetMapping("/stats")
    Map<String, Object> stats(@RequestParam(defaultValue = "30") int days) {
        current.admin();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("users", users.count());
        out.putAll(community.counts());
        out.put("openFeedback", feedback.open());
        out.put("traffic", stats.last(Math.min(Math.max(days, 1), 90)));
        return out;
    }

    @GetMapping("/reviews")
    List<CommunityService.AdminReview> reviews() { current.admin(); return community.adminReviews(); }

    @PostMapping("/reviews/{id}/hide") @ResponseStatus(HttpStatus.NO_CONTENT)
    void hide(@PathVariable Long id) { current.admin(); community.setHidden(id, true); }

    @PostMapping("/reviews/{id}/show") @ResponseStatus(HttpStatus.NO_CONTENT)
    void show(@PathVariable Long id) { current.admin(); community.setHidden(id, false); }

    @GetMapping("/feedback")
    List<kz.moodmap.community.Feedback.Dto> feedback() { current.admin(); return feedback.list(); }

    @PostMapping("/feedback/{id}/resolve") @ResponseStatus(HttpStatus.NO_CONTENT)
    void resolveFeedback(@PathVariable Long id) { current.admin(); feedback.resolve(id); }

    @GetMapping("/reports")
    List<CommunityService.AdminReport> reports() { current.admin(); return community.adminReports(); }

    @PostMapping("/reports/{id}/resolve") @ResponseStatus(HttpStatus.NO_CONTENT)
    void resolve(@PathVariable Long id) { current.admin(); community.resolve(id); }
}
