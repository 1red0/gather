/** Made-up guests the end-to-end database starts with. */
export const MOCK_GUESTS = [
  { name: "Ioana Exemplu", guest_type: "family", guest_side: "bride", menu_type: "vegetarian", rsvp_status: "yes" },
  { name: "Mihai Exemplu", guest_type: "friend", guest_side: "groom", menu_type: "standard" },
  { name: "Elena Fictiv", guest_type: "friend", guest_side: "both", menu_type: "standard", rsvp_status: "no" },
] as const;
