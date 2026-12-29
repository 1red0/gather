import { ActionIcons } from "./ActionIcons";
import { CategoryIcons } from "./CategoryIcons";
import { DetailIcons } from "./DetailIcons";
import { PageIcons } from "./PageIcons";

/** Every icon's drawing, on the page once; <NavIcon> shows one by its name. */
export const IconLibrary = () => (
  <svg className="icon-library" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <PageIcons />
    <CategoryIcons />
    <ActionIcons />
    <DetailIcons />
  </svg>
);
