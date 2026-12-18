package kz.moodmap.identity;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import kz.moodmap.engagement.EngagementService;
import kz.moodmap.shared.ApiException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class AuthController {
    public record UserDto(Long id, String name, String email, boolean admin) {}
    /** Редакция политики конфиденциальности; меняется вместе с текстом /privacy. */
    public static final String POLICY_VERSION = "2026-12-18";

    public record Register(@NotBlank(message = "Укажите имя") @Size(max = 60) String name,
                           @NotBlank(message = "Укажите email") @Email(message = "Неверный email") @Size(max = 254) String email,
                           @NotBlank @Size(min = 8, max = 72, message = "От 8 до 72 символов") String password,
                           @NotNull(message = "Нужно согласие на обработку персональных данных")
                           @AssertTrue(message = "Нужно согласие на обработку персональных данных") Boolean consent) {}
    public record Login(@NotBlank String email, @NotBlank String password) {}

    private final UserRepo users;
    private final PasswordEncoder encoder;
    private final AuthenticationManager auth;
    private final SecurityContextRepository contextRepo;
    private final CurrentUser current;
    private final EngagementService engagement;
    private final LoginThrottle throttle;
    private final kz.moodmap.community.CommunityService community;
    private final PasswordReset passwordReset;
    private final kz.moodmap.notify.Push push;
    private final kz.moodmap.community.Feedback feedback;

    public AuthController(UserRepo users, PasswordEncoder encoder, AuthenticationManager auth,
                          SecurityContextRepository contextRepo, CurrentUser current, EngagementService engagement, LoginThrottle throttle,
                          kz.moodmap.community.CommunityService community, PasswordReset passwordReset,
                          kz.moodmap.notify.Push push, kz.moodmap.community.Feedback feedback) {
        this.feedback = feedback;
        this.push = push;
        this.community = community;
        this.passwordReset = passwordReset;
        this.throttle = throttle;
        this.engagement = engagement;
        this.users = users; this.encoder = encoder; this.auth = auth; this.contextRepo = contextRepo; this.current = current;
    }

    UserDto dto(AppUser u) { return new UserDto(u.id, u.name, u.email, current.isAdmin(u)); }

    /** Текущая сессия для фронта: гостю — {user: null} с кодом 200, без ошибки в консоли браузера. */
    @GetMapping("/session")
    java.util.Map<String, Object> session() {
        java.util.Map<String, Object> m = new java.util.HashMap<>();
        m.put("user", current.find().map(this::dto).orElse(null));
        return m;
    }

    @GetMapping("/me")
    UserDto me() { return dto(current.get()); }

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    UserDto register(@Valid @RequestBody Register r, HttpServletRequest req, HttpServletResponse res) {
        String email = r.email().trim().toLowerCase();
        if (users.findByEmail(email).isPresent()) throw new ApiException(HttpStatus.CONFLICT, "EMAIL_TAKEN");
        if (r.password().equalsIgnoreCase(email) || r.password().equalsIgnoreCase(email.split("@")[0]))
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION", java.util.Map.of("fields", java.util.Map.of("password", "Пароль не должен совпадать с email")));
        AppUser u;
        try {
            AppUser nu = new AppUser(r.name().trim(), email, encoder.encode(r.password()));
            nu.consentAt = java.time.Instant.now();
            nu.consentVersion = POLICY_VERSION;
            u = users.saveAndFlush(nu);
        } catch (DataIntegrityViolationException e) { // гонка двух регистраций
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_TAKEN");
        }
        signIn(email, r.password(), req, res);
        return dto(u);
    }

    @PostMapping("/auth/login")
    UserDto login(@Valid @RequestBody Login l, HttpServletRequest req, HttpServletResponse res) {
        String email = l.email().trim().toLowerCase();
        String key = req.getRemoteAddr() + "|" + email;
        if (throttle.blocked(key)) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_ATTEMPTS");
        try {
            signIn(email, l.password(), req, res);
        } catch (ApiException e) {
            throttle.fail(key);
            throw e;
        }
        throttle.success(key);
        return dto(users.findByEmail(email).orElseThrow());
    }

    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest req) {
        var s = req.getSession(false);
        if (s != null) s.invalidate();
        SecurityContextHolder.clearContext();
    }

    @DeleteMapping("/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(HttpServletRequest req) {
        AppUser u = current.get();
        community.purge(u.id);
        passwordReset.purge(u.id);
        push.purge(u.id);
        feedback.purge(u.id);
        engagement.purge(u);
        logout(req);
    }

    private void signIn(String email, String password, HttpServletRequest req, HttpServletResponse res) {
        try {
            var a = auth.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(email, password));
            var ctx = SecurityContextHolder.createEmptyContext();
            ctx.setAuthentication(a);
            SecurityContextHolder.setContext(ctx);
            // защита от фиксации сессии: после входа — новый идентификатор
            if (req.getSession(false) != null) req.changeSessionId(); else req.getSession(true);
            contextRepo.saveContext(ctx, req, res);
        } catch (BadCredentialsException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "BAD_CREDENTIALS");
        } catch (AuthenticationException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "BAD_CREDENTIALS");
        }
    }
}
