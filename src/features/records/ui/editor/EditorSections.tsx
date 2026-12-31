"use client";

import { useId, useState, type ReactNode } from "react";

import type { Fold, Section } from "../../model/editor/sections";
import type { FieldConfig } from "../../model/resource-config";

type DrawField = (field: FieldConfig) => ReactNode;

/** Fields behind a line that opens them. It stays as they leave it, whatever they type. */
function FoldedFields({ fold: { title, fields, used }, draw }: { fold: Fold; draw: DrawField }) {
  const [startsOpen] = useState(used);
  return (
    <details className="form-fold" open={startsOpen}>
      <summary>{title}</summary>
      <div className="form-grid">{fields.map(draw)}</div>
    </details>
  );
}

function OneSection({ section, draw, children }: { section: Section; draw: DrawField; children?: ReactNode }) {
  const id = useId();
  const inside = (
    <>
      {section.fields.map(draw)}
      {section.fold && <FoldedFields fold={section.fold} draw={draw} />}
      {children}
    </>
  );
  if (section.title === null) return inside;
  return (
    <div className="form-section" role="group" aria-labelledby={id}>
      <h3 id={id}>{section.title}</h3>
      <div className="form-grid">{inside}</div>
    </div>
  );
}

/** A record's fields, section by section; `last` goes at the end of the last one. */
export const EditorSections = ({ sections, draw, last }: { sections: Section[]; draw: DrawField; last: ReactNode }) =>
  sections.map((section, index) => (
    <OneSection key={section.key} section={section} draw={draw}>
      {index === sections.length - 1 && last}
    </OneSection>
  ));
