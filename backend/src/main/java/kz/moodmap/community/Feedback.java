package kz.moodmap.community;

import jakarta.persistence.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import kz.moodmap.identity.CurrentUser;
import kz.moodmap.shared.ApiException;
import kz.moodmap.shared.RateLimiter;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@Entity @Table(name = "feedback")
class FeedbackEntry {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Column(nullable = false, length = 20) String topic;
    @Column(nullable = false, length = 2000) String message;
    @Column(length = 254) String email;
    Long userId;
    @Column(nullable = false, length = 10) String status = "OPEN";
    Instant createdAt = Instant.now();
}

interface FeedbackRepo extends JpaRepository<FeedbackEntry, Long> {
    List<FeedbackEntry> findTop200ByOrderByCreatedAtDesc();
    long countByStatus(String status);
    List<FeedbackEntry> findByUserId(Long userId);
}

/** Обратная связь: предложения, ошибки, вопросы. Без аккаунта можно оставить email для ответа (по желанию). */
@Service
@Transactional
public class Feedback {
    public record Dto(Long id, String topic, String message, String email, String status, Instant date) {}

    private final FeedbackRepo repo;
    private final RateLimiter limiter;

    Feedback(FeedbackRepo repo, Clock clock) {
        this.repo = repo;
        this.limiter = new RateLimiter(5, Duration.ofHours(1), clock);
    }

    void submit(String topic, String message, String email, Long userId, String ip) {
        if (!limiter.tryAcquire(ip)) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_REPORTS");
        FeedbackEntry f = new FeedbackEntry();
        f.topic = topic; f.message = message.trim(); f.userId = userId;
        f.email = email == null || email.isBlank() ? null : email.trim().toLowerCase();
        repo.save(f);
    }

    @Transactional(readOnly = true)
    public List<Dto> list() {
        return repo.findTop200ByOrderByCreatedAtDesc().stream().map(f -> new Dto(f.id, f.topic, f.message, f.email, f.status, f.createdAt)).toList();
    }

    public long open() { return repo.countByStatus("OPEN"); }

    public void resolve(Long id) {
        repo.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND")).status = "DONE";
    }

    /** Удаление аккаунта: обращения обезличиваются, email из них стирается. */
    public void purge(Long userId) { repo.findByUserId(userId).forEach(f -> { f.userId = null; f.email = null; }); }
}

@RestController
@RequestMapping("/api/feedback")
class FeedbackController {
    record Body(@NotBlank @Pattern(regexp = "IDEA|BUG|QUESTION|PLACE|OTHER") String topic,
                @NotBlank @Size(min = 10, max = 2000) String message,
                @Email @Size(max = 254) String email) {}

    private final Feedback feedback;
    private final CurrentUser current;

    FeedbackController(Feedback feedback, CurrentUser current) { this.feedback = feedback; this.current = current; }

    @PostMapping @ResponseStatus(HttpStatus.NO_CONTENT)
    void submit(@Valid @RequestBody Body b, HttpServletRequest req) {
        var me = current.find();
        feedback.submit(b.topic(), b.message(), me.map(u -> u.email).orElse(b.email()), me.map(u -> u.id).orElse(null), req.getRemoteAddr());
    }
}
