package kz.moodmap.shared;

import java.util.Map;
import org.springframework.http.HttpStatus;

public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    private final Map<String, Object> extra;

    public ApiException(HttpStatus status, String code, Map<String, Object> extra) {
        super(code);
        this.status = status; this.code = code; this.extra = extra;
    }

    public ApiException(HttpStatus status, String code) { this(status, code, Map.of()); }

    public HttpStatus status() { return status; }
    public String code() { return code; }
    public Map<String, Object> extra() { return extra; }
}
