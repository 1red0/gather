import { enumChoices } from "../choices";
import type { ResourceConfig } from "../resource-config";
import { currencyField, rateField, paymentFields, teamMenuFields, notesField } from "./shared-fields";

export const photoVideos: ResourceConfig = {
  key: "photo-videos",
  title: "Photo + video",
  navLabel: "Photo + video",
  icon: "photo",
  phrases: {
    add: "Add photo/video service",
    edit: "Edit photo/video service",
    added: "Photo/video service added.",
    updated: "Photo/video service updated.",
    deleted: "Photo/video service deleted.",
    empty: "No photo + video services yet",
    emptyHint: "Add your first photo/video service to get things moving.",
    allFilter: "All service types",
    details: "PHOTO + VIDEO DETAILS",
  },
  endpoint: "/api/v1/photo-videos",
  eyebrow: "SAVE THE GOOD PARTS",
  description: "Keep creative teams, contact details, and pricing together.",
  filter: "type",
  filterLabel: "Service type",
  filterOptions: enumChoices.photo_video_type,
  columns: [
    ["type", "Service"],
    ["description", "Description"],
    ["contact_email", "Email"],
    ["price", "Price"],
    ["team_menus", "Team menus"],
    ["payment_status", "Payment"],
  ],
  fields: [
    { name: "type", label: "Service type", kind: "select", choices: enumChoices.photo_video_type, required: true },
    { name: "description", label: "Description", kind: "textarea", wide: true },
    { name: "contact_email", label: "Contact email", kind: "email" },
    { name: "contact_phone", label: "Contact phone", kind: "tel" },
    { name: "contact_website", label: "Website", kind: "url", wide: true },
    ...teamMenuFields,
    currencyField,
    rateField,
    { name: "price", label: "Price", kind: "number", step: "0.01", money: true },
    ...paymentFields,
    notesField,
  ],
};
