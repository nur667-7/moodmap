package kz.moodmap.engagement;

/** Уровень n достигается при 50·n·(n−1) XP. */
public final class Levels {
    private Levels() {}

    public static int of(long xp) {
        int n = 1;
        while (xpFor(n + 1) <= xp) n++;
        return n;
    }

    public static long xpFor(int level) { return 50L * level * (level - 1); }
}
