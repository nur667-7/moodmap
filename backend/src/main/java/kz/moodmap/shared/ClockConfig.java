package kz.moodmap.shared;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class ClockConfig {
    public static final ZoneId ALMATY = ZoneId.of("Asia/Almaty");

    @Bean
    Clock clock() {
        return Clock.system(ALMATY);
    }
}
