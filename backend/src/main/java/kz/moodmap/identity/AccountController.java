package kz.moodmap.identity;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import kz.moodmap.shared.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Управление аккаунтом: смена имени и пароля. Пароль меняется только при верном текущем. */
@RestController
@RequestMapping("/api/me")
class AccountController {
    record Profile(@NotBlank(message = "Укажите имя") @Size(max = 60) String name) {}
    record Password(@NotBlank String current, @NotBlank @Size(min = 8, max = 72) String next) {}

    private final CurrentUser current;
    private final UserRepo users;
    private final PasswordEncoder encoder;
    private final LoginThrottle throttle;

    AccountController(CurrentUser current, UserRepo users, PasswordEncoder encoder, LoginThrottle throttle) {
        this.current = current; this.users = users; this.encoder = encoder; this.throttle = throttle;
    }

    @PutMapping("/profile") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    void profile(@Valid @RequestBody Profile p) {
        AppUser u = current.get();
        u.name = p.name().trim();
        users.save(u);
    }

    @PutMapping("/password") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    void password(@Valid @RequestBody Password p, HttpServletRequest req) {
        AppUser u = current.get();
        String key = req.getRemoteAddr() + "|pw|" + u.email;
        if (throttle.blocked(key)) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_ATTEMPTS");
        if (!encoder.matches(p.current(), u.passwordHash)) {
            throttle.fail(key);
            throw new ApiException(HttpStatus.BAD_REQUEST, "WRONG_PASSWORD");
        }
        if (p.next().equalsIgnoreCase(u.email)) throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION");
        u.passwordHash = encoder.encode(p.next());
        users.save(u);
        throttle.success(key);
    }
}
