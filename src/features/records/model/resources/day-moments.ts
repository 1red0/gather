import type { ResourceConfig } from "../resource-config";

/** What happens on the wedding day; its page is features/day-plan. */
export const dayMoments: ResourceConfig = {
  key: "day-moments",
  title: "Day plan",
  navLabel: "Day plan",
  icon: "clock",
  phrases: {
    add: "Add moment",
    edit: "Edit moment",
    added: "Moment added.",
    updated: "Moment updated.",
    deleted: "Moment deleted.",
    empty: "Nothing planned yet",
    emptyHint: "Add what happens and when, from getting ready to the cake.",
    details: "MOMENT DETAILS",
  },
  endpoint: "/api/v1/day-moments",
  eyebrow: "HOUR BY HOUR",
  description:
    "What happens on the wedding day, where, and who is in charge. Export the PDF for the vendors and whoever helps you.",
  columns: [
    ["time", "Time"],
    ["title", "What happens"],
    ["place", "Where"],
    ["assignee", "Who"],
  ],
  fields: [
    {
      name: "time",
      label: "Time",
      kind: "time",
      required: true,
      hint: "Anything before 05:00 is the night after the wedding.",
    },
    { name: "place", label: "Where" },
    { name: "title", label: "What happens", required: true, wide: true },
    { name: "assignee", label: "Who is in charge", wide: true, hint: "One person or more, with commas between them." },
    {
      name: "details",
      label: "Details",
      kind: "textarea",
      wide: true,
      hint: "In the PDF too, so write nothing here that only you should read.",
    },
  ],
};
