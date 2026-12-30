/** Turns the selected table or room item by an eighth. */
export const TurnButton = ({ arrow, text, onClick }: { arrow: "↺" | "↻"; text: string; onClick: () => void }) => (
  <button className="button button-secondary room-turn" type="button" onClick={onClick} aria-label={text} title={text}>
    {arrow}
  </button>
);
