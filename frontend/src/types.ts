export interface UnsplashPhoto {
  id: string;
  url: string;
  thumb: string;
  altDescription: string;
  photographer: string;
  photographerUrl: string;
}

export interface Highlight {
  title: string;
  date: string;
  description: string;
}

export interface TravelPlan {
  destination: string;
  destinationOverview: string;
  highlights: Highlight[];
  optionalAddOns: string;
}


export interface TravelAPIResponse {
  plan: TravelPlan;
  photos: UnsplashPhoto[];
  message: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  plan?: TravelPlan;        // structured plan, only on assistant messages
  photos?: UnsplashPhoto[];
}

export interface TripBrief {
  destination: string;
  destinationCity: string | null;
  durationDays: number | null;
  travelMonth: string | null;
  budget: { amount: number; currency: string } | null;
  partySize: number | null;
  pace: "relaxed" | "moderate" | "packed" | null;
  interests: string[];
  constraints: string[];
}

export interface ResolvedPlace {
  name: string;
  country: string;
  countryCode: string;
  admin1: string | null;
  latitude: number;
  longitude: number;
  timezone: string;
  population: number | null;
}
