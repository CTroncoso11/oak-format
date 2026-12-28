/** Packages in a file, and the weight of all of them together as JSON in UTF-8. */
export const PACKAGES_MAX = 5;
export const PACKAGES_BYTES_MAX = 256 * 1024;
/** How many styles can be one over another. */
export const STYLE_LEVELS_MAX = 4;
/** Boxes that blur or shine at the same time. */
export const BLURS_MAX = 20;
export const BLUR_MAX = 12;
export const GLOW_MAX = 24;
export const RIPPLE_MIN = 1;
export const RIPPLE_MAX = 5;
/** The figure of the sparks of an animation. */
export const BURST_FIGURES = ['drop', 'circle', 'square', 'star', 'heart'] as const;
export type BurstFigure = (typeof BURST_FIGURES)[number];

/** `owner/name`, each part of 2 to 40 letters. */
export const PACKAGE_NAME = /^[a-z][a-z\d-]{1,39}\/[a-z][a-z\d-]{1,39}$/;
export const PACKAGE_VERSION_MAX = 9999;
export const PACKAGE_LICENSES = ['CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'MIT', 'Apache-2.0', 'all-rights-reserved'] as const;
export type PackageLicense = (typeof PACKAGE_LICENSES)[number];
