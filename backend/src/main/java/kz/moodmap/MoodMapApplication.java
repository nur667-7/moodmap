package kz.moodmap;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
@org.springframework.scheduling.annotation.EnableScheduling
public class MoodMapApplication {
    public static void main(String[] args) {
        SpringApplication.run(MoodMapApplication.class, args);
    }
}
