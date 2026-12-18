package kz.moodmap.engagement;

import java.util.List;

/** Шаблоны квестов недели живут в коде, не в БД (docs/03-architecture.md §5). */
enum Quests {
    MOOD2("Посетить 2 места с настроением «%s»", 2, 100),
    NEW_PLACE("Посетить новое место", 1, 50),
    DISTRICT("Отметить визит в районе «%s»", 1, 75),
    VOTES3("Оценить атмосферу 3 мест", 3, 100),
    FREE("Посетить место со свободным входом", 1, 50);

    final String title; final int target, xp;
    Quests(String title, int target, int xp) { this.title = title; this.target = target; this.xp = xp; }

    boolean takesParam() { return this == MOOD2 || this == DISTRICT; }

    static final List<Quests> ALL = List.of(values());
}
