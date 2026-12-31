/* The ranges, limits and usual values of the look, the animations, the packets, the actions and the own icons of a file. No imports: every part of the program reads them here. Times are in milliseconds, lengths in pixels and angles in degrees. */

/** Deepest nesting of a document, as text and as data: what the writer accepts, both readers can read again. Deeper ones are not diagrams, and overflow the stack. */
export const NESTING_MAX = 500;

/** How far a shadow falls to each side. */
export const SHADOW_SHIFT_MAX = 64;
export const SHADOW_BLUR_MAX = 64;
/** The most a style or a box rounds its corners; a free shape can write a bigger `radius` itself. */
export const RADIUS_MAX = 64;

export const DASH_PARTS_MIN = 2;
export const DASH_PARTS_MAX = 6;
export const DASH_MIN = 0.5;
export const DASH_MAX = 64;

export const GRADIENT_ANGLE_MAX = 360;
/** From top to bottom. */
export const GRADIENT_ANGLE = 90;

export const HEAD_SIZE_MIN = 0.5;
export const HEAD_SIZE_MAX = 4;

export const CARRY_EVERY_MIN_MS = 200;
export const CARRY_EVERY_MAX_MS = 60_000;
export const CARRY_EVERY_MS = 1200;

/** The most days or weeks of a `duration` or a `lag` of a plan: the drawing and the analysis go through them day by day. */
export const PLAN_SPAN_MAX = 9999;

export const FRAMES_MAX = 20;
export const MOTION_MIN_MS = 100;
export const MOTION_MAX_MS = 60_000;
export const SCALE_MAX = 4;
export const SHIFT_MAX = 4000;
export const TURN_MAX = 3600;

/** Ranges of the four numbers of an own curve: those of the time, and those of the value. */
export const EASE_TIME_MIN = 0;
export const EASE_TIME_MAX = 1;
export const EASE_VALUE_MIN = -2;
export const EASE_VALUE_MAX = 3;

export const PACKET_SIZE_MIN = 6;
export const PACKET_SIZE_MAX = 64;
export const PACKET_SIZE = 14;

/** Per diagram. */
export const ACTIONS_MAX = 200;
export const ACTION_LEVELS_MAX = 8;
export const SEND_LEGS_MAX = 12;
export const PACKETS_ON_SCREEN_MAX = 60;
/** The longest round of a diagram with actions. */
export const SCENE_MAX_MS = 60_000;
/** The most `times` and `count` of an action: the shortest animation repeated during the longest round. */
export const REPEAT_MAX = SCENE_MAX_MS / MOTION_MIN_MS;
/** Points of all the repetitions of a round, so its file can be opened: what repeats after them is not drawn. */
export const ROUND_POINTS_MAX = 200_000;

/** The most steps between no blur and the biggest one: a blur does not change little by little. */
export const BLUR_STEPS = 24;

/** What one packet takes of those points. */
export const TRIP_POINTS = 25;

/** How long a step without actions lasts, and one with a text. */
export const STEP_MS = 1700;
export const LABELLED_STEP_MS = 2600;

/** What an action takes when it does not say it; `play` takes the length of its animation. */
export const SEND_LEG_MS = 900;
export const SET_MS = 250;
export const SHOW_MS = 400;
export const SEND_EVERY_MS = 200;
export const SLIDE_PX = 24;

export const ICONS_MAX = 40;
export const ICON_BYTES_MAX = 32 * 1024;
/** All the own icons of a file. */
export const ICONS_BYTES_MAX = 256 * 1024;
/** Elements inside its `<svg>`, and how deep they go. */
export const ICON_ELEMENTS_MAX = 500;
export const ICON_LEVELS_MAX = 16;

/* What came with `format 5`. */
/** How far the light around a piece reaches. */
export const PIECE_GLOW_MAX = 40;
export const PIECE_SCALE_MIN = 0.25;
export const PIECE_SCALE_MAX = 4;
export const PIECE_SHIFT_MAX = 4000;
export const PIECE_TURN_MAX = 360;
/** How much a connection rounds its corners. */
export const CORNER_MAX = 64;
export const PATTERN_SIZE_MIN = 6;
export const PATTERN_SIZE_MAX = 200;
export const PATTERN_SIZE = 40;
/** The most room that a page adds around the drawing. */
export const PAGE_PAD_MAX = 200;
/** The colours of the series of a chart, of the branches of a map and of the lanes of a git graph. */
export const SERIES_COLORS_MAX = 8;

/* The size of a drawing. Nothing is refused for it: over these, whoever draws at each key asks first. */
/** The bars, cells, slices and points of a chart, and the columns and the cells of the load of a plan. With them the editor takes 0.7 s for each key; with 90,000 it takes 1.7 s, and with 250,000 the browser stops. */
export const DRAWN_MARKS_MAX = 40_000;
/** The values of a line weigh little without a dot on each: these make as much text as one bar. */
export const LINE_VALUES_PER_MARK = 10;
/** A line draws the dots of its values up to these categories. */
export const DOTTED_CATEGORIES_MAX = 24;
/** The height that a wireframe asks for, in pixels. A browser makes an image of 50,000, and none of 100,000. */
export const WIREFRAME_HEIGHT_MAX = 50_000;
