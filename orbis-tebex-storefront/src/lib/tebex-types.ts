export type TebexListResponse<T> = { data: T };

export type TebexCategory = {
  id?: number | string;
  name?: string;
  description?: string | null;
  packages?: TebexPackage[];
};

export type TebexPackage = {
  id?: number | string;
  name?: string;
  description?: string | null;
  image?: string | null;
  // Tebex may expose multiple price fields depending on endpoint.
  price?: number;
  base_price?: number;
  total_price?: number;
  currency?: string;
  // allow extra fields without crashing
  [k: string]: unknown;
};

export type TebexBasket = {
  id?: string;
  ident?: string;
  complete?: boolean;
  username?: string | null;
  username_id?: number;
  base_price?: number;
  sales_tax?: number;
  total_price?: number;
  currency?: string;
  coupons?: Array<{ code?: string; discount?: number; [k: string]: unknown }>;
  giftcards?: Array<{ code?: string; balance?: number; [k: string]: unknown }>;
  creator_code?: string | null;
  packages?: Array<{
    package_id?: string | number;
    id?: string | number;
    name?: string;
    quantity?: number;
    price?: number;
    base_price?: number;
    total_price?: number;
    image?: string | null;
    [k: string]: unknown;
  }>;
  links?: { checkout?: string; [k: string]: unknown };
  [k: string]: unknown;
};
