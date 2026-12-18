package kz.moodmap.shared;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/** SPA без «#»: пути вроде /place/kok-tobe отдают index.html, маршрут разбирает фронт. Файлы (с точкой) и /api не трогаем. */
@Controller
public class SpaForward {
    @GetMapping({"/{a:^(?!api$)[^.]*}", "/{a:^(?!api$)[^.]*}/{b:[^.]*}"})
    public String forward() {
        return "forward:/index.html";
    }
}
