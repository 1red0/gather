/** The A4 page every PDF is laid out on, in points, measured from its lower left corner. */
export const PAGE_WIDTH = 595.28;
export const PAGE_HEIGHT = 841.89;
export const MARGIN = 42;
export const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
/** Kept free at the bottom of each page for the footer. */
const FOOTER_SPACE = 34;
/** The lowest y content may reach. */
export const CONTENT_BOTTOM = MARGIN + FOOTER_SPACE;
/** Room on an empty page, between the top margin and the footer. */
export const PAGE_SPACE = PAGE_HEIGHT - MARGIN - CONTENT_BOTTOM;
