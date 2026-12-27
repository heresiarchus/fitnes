package app.fitnes.journal;

/** The time of day and its colours: the same as `.sky-*` in src/styles.css. */
final class Sky {
    enum Phase { MORNING, DAY, EVENING, NIGHT }

    final Phase phase;
    /** Sky top and bottom, sun, cloud, far and near hill, ground, trail and person, text over the sky, light band. */
    final int k1, k2, sun, cloud, h1, h2, h3, trail, text, band;

    private Sky(Phase phase, int... c) {
        this.phase = phase;
        k1 = c[0]; k2 = c[1]; sun = c[2]; cloud = c[3]; h1 = c[4]; h2 = c[5]; h3 = c[6]; trail = c[7]; text = c[8]; band = c[9];
    }

    /** Hours at which the sky changes, and midnight, when the day starts from nothing. */
    static final int[] CHANGES = {0, 5, 11, 17, 22};

    static Phase phaseAt(int hour) {
        return hour >= 5 && hour < 11 ? Phase.MORNING : hour >= 11 && hour < 17 ? Phase.DAY : hour >= 17 && hour < 22 ? Phase.EVENING : Phase.NIGHT;
    }

    static Sky of(Phase p, boolean dark) {
        switch (p) {
            case MORNING:
                return dark
                    ? new Sky(p, 0xff4d3352, 0xffd08466, 0xffffb873, 0x4dffe2ce, 0xff85505f, 0xff5a3850, 0xff2f2038, 0xffffeadb, 0xffffffff, 0xffffc79c)
                    : new Sky(p, 0xffffc89c, 0xfffff0dd, 0xffff9d3c, 0xbfffffff, 0xfff2b597, 0xffc98279, 0xff5e4a66, 0xffffffff, 0xff3a2030, 0xffffdcbf);
            case DAY:
                return dark
                    ? new Sky(p, 0xff0b3452, 0xff3f8fb3, 0xffffd45a, 0x52ffffff, 0xff2f6f66, 0xff1d4f48, 0xff102d2a, 0xffe4fff5, 0xffffffff, 0xffa9e6cf)
                    : new Sky(p, 0xff86ccff, 0xffe4f5ff, 0xffffce2e, 0xe6ffffff, 0xffa4d5c0, 0xff56a98c, 0xff1a6a5d, 0xffffffff, 0xff0a2d44, 0xffd8f3e6);
            case EVENING:
                return new Sky(p, 0xff2f2358, 0xffff8a5e, 0xffffd27a, 0x59ffd6be, 0xffa8526c, 0xff6b345e, 0xff2a1a3b, 0xffffe9d2, 0xffffffff, 0xffffb27d);
            default:
                return new Sky(Phase.NIGHT, 0xff07131f, 0xff1e4263, 0xfff3ecce, 0x00000000, 0xff1b3f58, 0xff122d42, 0xff091926, 0xffcfe6ff, 0xffffffff, 0xffbcd9f5);
        }
    }
}
