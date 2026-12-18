package kz.moodmap.engagement;

import java.util.List;

/** Шаблоны квестов недели живут в коде, не в БД (docs/03-architecture.md §5). */
enum Quests {
    MOOD2("Посети 2 места с настроением «%s»", 2, 100),
    NEW_PLACE("Сходи в место, где ты ещё не был", 1, 50),
    DISTRICT("Отметься в районе «%s»", 1, 75),
    VOTES3("Оцени настроение в 3 местах", 3, 100),
    FREE("Сходи куда-нибудь бесплатное", 1, 50);

    final String title; final int target, xp;
    Quests(String title, int target, int xp) { this.title = title; this.target = target; this.xp = xp; }

    boolean takesParam() { return this == MOOD2 || this == DISTRICT; }

    static final List<Quests> ALL = List.of(values());
}
