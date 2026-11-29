export interface PageRequest {
  page: number;
  pageSize: number;
}

/** One page of a longer list, as returned by list endpoints. */
export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasNext: boolean;
}
