export const SORT_FIELDS = ['name', 'price', 'createdAt'] as const;
export const SORT_ORDERS = ['asc', 'desc'] as const;

export type SortField = (typeof SORT_FIELDS)[number];
export type SortOrder = (typeof SORT_ORDERS)[number];

export interface CreateProductData {
  name: string;
  category: string;
  price: number;
}

export interface ListProductsParams {
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy: SortField;
  order: SortOrder;
  page: number;
  limit: number;
}

export interface ProductResponse {
  id: number;
  name: string;
  category: string;
  price: number;
  createdAt: Date;
}

export interface ProductListResponse {
  data: ProductResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
