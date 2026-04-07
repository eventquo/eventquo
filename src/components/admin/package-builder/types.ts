export interface LineItem {
  id: string;
  label: string;
  item_type: string;
  price: number;
  has_quantity: boolean;
  unit_label: string | null;
  sort_order: number;
  is_active: boolean;
  description: string;
  is_popular: boolean;
  teaser_text: string;
  suggested_slot: string;
  image_url: string;
  show_on_itinerary: boolean;
}

export const SUGGESTED_SLOTS = [
  "Morning",
  "Ceremony",
  "Cocktail Hour",
  "Reception",
  "Late Night",
  "Full Day",
] as const;

export const emptyForm = {
  label: "",
  price: "",
  has_quantity: false,
  unit_label: "",
  item_type: "package",
  description: "",
  is_popular: false,
  teaser_text: "",
  suggested_slot: "",
  image_url: "",
  show_on_itinerary: false,
};

export type ItemForm = typeof emptyForm;
