/** User representation that is safe to expose to the client. */
export interface SafeUser {
  id: string;
  email: string;
  name: string;
  locale: "ru" | "en";
}
