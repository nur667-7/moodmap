package kz.moodmap.identity;

import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import kz.moodmap.shared.ApiException;

/** userId всегда берётся из сессии, никогда из запроса. */
@Component
public class CurrentUser {
    private final UserRepo users;

    public CurrentUser(UserRepo users) { this.users = users; }

    public Optional<AppUser> find() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a == null || !a.isAuthenticated() || "anonymousUser".equals(a.getPrincipal())) return Optional.empty();
        return users.findByEmail(a.getName());
    }

    public AppUser get() {
        return find().orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
    }
}
