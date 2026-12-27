const WEB = 'https://openarchkit.dev/docs/images/';
const local = (depth: number): string => `${'../'.repeat(depth)}images/`;

/** A page of the guide with the pictures of the web. `depth` is 1 for a page of `docs/en` and 2 for one of `docs/en/types`. */
export const packedPictures = (page: string, depth: number): string => page.replaceAll(`](${local(depth)}`, `](${WEB}`);

/** The same page with the pictures of the repository again. */
export const sourcePictures = (page: string, depth: number): string => page.replaceAll(`](${WEB}`, `](${local(depth)}`);
