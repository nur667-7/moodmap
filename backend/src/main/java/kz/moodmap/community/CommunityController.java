package kz.moodmap.community;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import kz.moodmap.identity.CurrentUser;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/places/{slug}")
public class CommunityController {
    public record ReviewBody(@Min(1) @Max(5) int rating, @NotBlank @Size(min = 10, max = 1000) String text) {}
    public record ReportBody(@NotBlank String type, @Size(max = 1000) String comment, Long reviewId) {}

    private final CommunityService svc;
    private final CurrentUser current;

    public CommunityController(CommunityService svc, CurrentUser current) { this.svc = svc; this.current = current; }

    @GetMapping("/reviews")
    CommunityService.Reviews reviews(@PathVariable String slug) { return svc.list(slug, current.find().orElse(null)); }

    @PutMapping("/reviews") @ResponseStatus(HttpStatus.NO_CONTENT)
    void review(@PathVariable String slug, @Valid @RequestBody ReviewBody b) { svc.upsert(current.get(), slug, b.rating(), b.text()); }

    @DeleteMapping("/reviews") @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteReview(@PathVariable String slug) { svc.deleteOwn(current.get(), slug); }

    /** Сообщить о неточности можно и без аккаунта; не больше 10 сообщений в час с одного адреса. */
    @PostMapping("/reports") @ResponseStatus(HttpStatus.NO_CONTENT)
    void report(@PathVariable String slug, @Valid @RequestBody ReportBody b, HttpServletRequest req) {
        svc.report(slug, b.reviewId(), b.type(), b.comment(), current.find().orElse(null), req.getRemoteAddr());
    }
}
