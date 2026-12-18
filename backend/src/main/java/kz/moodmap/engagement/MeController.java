package kz.moodmap.engagement;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;
import kz.moodmap.identity.CurrentUser;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class MeController {
    public record VisitBody(@NotBlank String slug,
                            @DecimalMin("-90") @DecimalMax("90") double lat,
                            @DecimalMin("-180") @DecimalMax("180") double lng,
                            @DecimalMin("0") double accuracyM) {}
    public record VoteBody(@NotEmpty List<String> moods) {}

    private final EngagementService svc;
    private final CurrentUser current;
    private final kz.moodmap.community.CommunityService community;

    public MeController(EngagementService svc, CurrentUser current, kz.moodmap.community.CommunityService community) {
        this.svc = svc; this.current = current; this.community = community;
    }

    @GetMapping("/me/saved") List<String> saved() { return svc.saved(current.get().id); }

    @PutMapping("/me/saved/{slug}") @ResponseStatus(HttpStatus.NO_CONTENT)
    void save(@PathVariable String slug) { svc.save(current.get().id, slug); }

    @DeleteMapping("/me/saved/{slug}") @ResponseStatus(HttpStatus.NO_CONTENT)
    void unsave(@PathVariable String slug) { svc.unsave(current.get().id, slug); }

    @GetMapping("/me/progress") EngagementService.Progress progress() { return svc.progress(current.get()); }

    @GetMapping(value = "/me/export", produces = "application/json")
    org.springframework.http.ResponseEntity<java.util.Map<String, Object>> export() {
        return org.springframework.http.ResponseEntity.ok()
                .header("Content-Disposition", "attachment; filename=\"moodmap-my-data.json\"")
                .body(withReviews(svc.export(current.get())));
    }

    private java.util.Map<String, Object> withReviews(java.util.Map<String, Object> m) {
        m.put("reviews", community.export(current.get().id));
        return m;
    }

    @GetMapping("/me/quests") List<EngagementService.QuestDto> quests() { return svc.quests(current.get().id); }

    @PostMapping("/visits")
    EngagementService.VisitResult visit(@Valid @RequestBody VisitBody b) {
        return svc.checkIn(current.get(), b.slug(), b.lat(), b.lng(), b.accuracyM());
    }

    @PostMapping("/visits/{id}/mood-votes")
    List<EngagementService.Xp> vote(@PathVariable Long id, @Valid @RequestBody VoteBody b) {
        return svc.vote(current.get(), id, b.moods());
    }
}
