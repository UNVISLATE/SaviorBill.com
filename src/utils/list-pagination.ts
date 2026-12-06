export const BLOG_PAGE_1_SIZE = 10; // 1 featured + 9 grid cards (3 full rows of 3)
export const BLOG_PAGE_N_SIZE = 9;  // 3 full rows of 3

export const HUB_PAGE_SIZE = 12;    // 4 full rows of 3

export function getTotalPages(totalCount: number, page1Size: number, pageNSize: number): number {
  if (totalCount <= page1Size) return 1;
  return 1 + Math.ceil((totalCount - page1Size) / pageNSize);
}

export function getPagedSlice<T>(
  items: T[],
  page: number,
  page1Size: number,
  pageNSize: number
): {
  featured: T | null;
  gridItems: T[];
  totalPages: number;
  currentPage: number;
} {
  const totalPages = getTotalPages(items.length, page1Size, pageNSize);
  const currentPage = Math.max(1, Math.min(page, totalPages));

  if (currentPage === 1) {
    const slice = items.slice(0, page1Size);
    return {
      featured: slice[0] || null,
      gridItems: slice.slice(1),
      totalPages,
      currentPage,
    };
  }

  const start = page1Size + (currentPage - 2) * pageNSize;
  const end = start + pageNSize;
  return {
    featured: null,
    gridItems: items.slice(start, end),
    totalPages,
    currentPage,
  };
}

export function getUniformPageSlice<T>(
  items: T[],
  page: number,
  pageSize: number
): {
  items: T[];
  totalPages: number;
  currentPage: number;
} {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.max(1, Math.min(page, totalPages));
  const start = (currentPage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    totalPages,
    currentPage,
  };
}
