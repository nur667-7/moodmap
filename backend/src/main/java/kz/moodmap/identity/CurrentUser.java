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
    private final java.util.Set<String> admins;

    /** Администраторы задаются списком email в ADMIN_EMAILS (через запятую). */
    public CurrentUser(UserRepo users, @org.springframework.beans.factory.annotation.Value("${ADMIN_EMAILS:}") String adminEmails) {
        this.users = users;
        this.admins = java.util.Arrays.stream(adminEmails.split(",")).map(String::trim).map(String::toLowerCase)
                .filter(s -> !s.isEmpty()).collect(java.util.stream.Collectors.toSet());
    }

    public boolean isAdmin(AppUser u) { return u != null && admins.contains(u.email); }

    public AppUser admin() {
        AppUser u = get();
        if (!isAdmin(u)) throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN");
        return u;
    }

    public Optional<AppUser> find() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a == null || !a.isAuthenticated() || "anonymousUser".equals(a.getPrincipal())) return Optional.empty();
        return users.findByEmail(a.getName());
    }

    public AppUser get() {
        return find().orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
    }
}
