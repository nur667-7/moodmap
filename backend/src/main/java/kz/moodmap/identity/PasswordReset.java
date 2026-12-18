package kz.moodmap.identity;

import jakarta.persistence.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import kz.moodmap.shared.ApiException;
import kz.moodmap.shared.RateLimiter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@Entity @Table(name = "password_reset_tokens", indexes = @Index(columnList = "tokenHash", unique = true))
class ResetToken {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Column(nullable = false) Long userId;
    @Column(nullable = false, length = 64) String tokenHash;
    @Column(nullable = false) Instant expiresAt;
    Instant usedAt;
    protected ResetToken() {}
    ResetToken(Long userId, String tokenHash, Instant expiresAt) { this.userId = userId; this.tokenHash = tokenHash; this.expiresAt = expiresAt; }
}

interface ResetTokenRepo extends JpaRepository<ResetToken, Long> {
    Optional<ResetToken> findByTokenHash(String hash);
    List<ResetToken> findByUserIdAndUsedAtIsNull(Long userId);
    void deleteByUserId(Long userId);
}

/**
 * Восстановление пароля. Токен: 32 случайных байта, в базе только SHA-256, срок 30 минут, одноразовый.
 * Ответ на запрос не раскрывает, зарегистрирован ли email. Без SMTP ссылка пишется в лог (режим разработки).
 */
@Service
@Transactional
public class PasswordReset {
    private static final Logger log = LoggerFactory.getLogger(PasswordReset.class);
    static final Duration TTL = Duration.ofMinutes(30);

    private final UserRepo users;
    private final ResetTokenRepo tokens;
    private final PasswordEncoder encoder;
    private final ObjectProvider<JavaMailSender> mail;
    private final Clock clock;
    private final String appUrl, from;
    private final RateLimiter perEmail;
    private final SecureRandom random = new SecureRandom();

    PasswordReset(UserRepo users, ResetTokenRepo tokens, PasswordEncoder encoder, ObjectProvider<JavaMailSender> mail, Clock clock,
                  @Value("${APP_URL:http://localhost:8080}") String appUrl, @Value("${MAIL_FROM:no-reply@moodmap.local}") String from) {
        this.users = users; this.tokens = tokens; this.encoder = encoder; this.mail = mail; this.clock = clock;
        this.appUrl = appUrl.replaceAll("/$", ""); this.from = from;
        this.perEmail = new RateLimiter(3, Duration.ofHours(1), clock);
    }

    static String sha256(String s) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    public void request(String rawEmail) {
        String email = rawEmail.trim().toLowerCase();
        if (!perEmail.tryAcquire(email)) return; // молча: не раскрываем, существует ли адрес
        users.findByEmail(email).ifPresent(u -> {
            byte[] b = new byte[32];
            random.nextBytes(b);
            String token = Base64.getUrlEncoder().withoutPadding().encodeToString(b);
            tokens.findByUserIdAndUsedAtIsNull(u.id).forEach(t -> t.usedAt = clock.instant()); // старые ссылки недействительны
            tokens.save(new ResetToken(u.id, sha256(token), clock.instant().plus(TTL)));
            String link = appUrl + "/reset?token=" + token;
            JavaMailSender sender = mail.getIfAvailable();
            if (sender == null) {
                log.warn("SMTP не настроен. Ссылка для сброса пароля ({}): {}", email, link);
                return;
            }
            SimpleMailMessage m = new SimpleMailMessage();
            m.setFrom(from);
            m.setTo(email);
            m.setSubject("MoodMap: восстановление пароля");
            m.setText("Здравствуйте, " + u.name + ".\n\nЧтобы задать новый пароль, перейдите по ссылке (действует 30 минут):\n"
                    + link + "\n\nЕсли вы не запрашивали восстановление, просто проигнорируйте это письмо.\n\nMoodMap");
            sender.send(m);
        });
    }

    public void reset(String token, String password) {
        ResetToken t = tokens.findByTokenHash(sha256(token)).orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "RESET_INVALID"));
        if (t.usedAt != null || clock.instant().isAfter(t.expiresAt)) throw new ApiException(HttpStatus.BAD_REQUEST, "RESET_INVALID");
        AppUser u = users.findById(t.userId).orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "RESET_INVALID"));
        u.passwordHash = encoder.encode(password);
        t.usedAt = clock.instant();
    }

    public void purge(Long userId) { tokens.deleteByUserId(userId); }
}

@RestController
@RequestMapping("/api/auth")
class PasswordResetController {
    record Forgot(@NotBlank @Email @Size(max = 254) String email) {}
    record Reset(@NotBlank @Size(max = 100) String token, @NotBlank @Size(min = 8, max = 72) String password) {}

    private final PasswordReset svc;

    PasswordResetController(PasswordReset svc) { this.svc = svc; }

    @PostMapping("/forgot") @ResponseStatus(HttpStatus.NO_CONTENT)
    void forgot(@Valid @RequestBody Forgot f) { svc.request(f.email()); }

    @PostMapping("/reset") @ResponseStatus(HttpStatus.NO_CONTENT)
    void reset(@Valid @RequestBody Reset r) { svc.reset(r.token(), r.password()); }
}
