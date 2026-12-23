export const propertyTypes = ["Shophouse", "Office", "Retail"] as const;
export const deals = ["rent", "sale"] as const;
export const statuses = ["Published", "Draft"] as const;
export const sorts = ["new", "low", "high", "size"] as const;

export type PropertyType = (typeof propertyTypes)[number];
export type Deal = (typeof deals)[number];
export type Status = (typeof statuses)[number];
export type Sort = (typeof sorts)[number];

/** What the API sends for a card, a detail page or a map pin. */
export interface Listing {
  id: string;
  title: string;
  type: PropertyType;
  deal: Deal;
  price: number;
  size: number;
  areaId: string;
  x: number;
  y: number;
  lat: number;
  lng: number;
  verified: boolean;
  features: string[];
  description: string;
  agent: string;
  imageUrl: string;
  photos: string[];
  status: Status;
  isDemo: boolean;
  mine: boolean;
  createdAt: string;
  updatedAt: string;
}

/** The same shape for every map provider. */
export interface Pin {
  id: string;
  lat: number;
  lng: number;
  title: string;
  category: "property";
  imageUrl: string;
  price: number;
  deal: Deal;
}

export interface ListingInput {
  title: string;
  type: PropertyType;
  deal: Deal;
  price: number;
  size: number;
  areaId: string;
  x: number;
  y: number;
  features: string[];
  description: string;
  agent: string;
  status: Status;
  photos: string[];
}

export interface ListingQuery {
  deal?: Deal;
  type?: PropertyType;
  areaId?: string;
  minPrice?: number;
  maxPrice?: number;
  minSize?: number;
  maxSize?: number;
  verified?: boolean;
  q?: string;
  ids?: string[];
  bbox?: { south: number; west: number; north: number; east: number };
  sort: Sort;
  page: number;
  pageSize: number;
}
