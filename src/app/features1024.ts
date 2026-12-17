/**
 * cloud_51 (SPEC §1): a flag hides an UNFINISHED entry point of 1.0.24 so nothing half-built reaches a build; removed at T13 (release).
 * `bookmarks` (T10, A-264): the verse menu's «Закладка», the reader's header icon, «Моє» -> «Мої закладки», the start page's block.
 */
export const FEATURES_1024 = { bookmarks: true } as const;
