/** What a select offers: the value kept and the words shown for it. */
export const Options = ({ choices }: { choices: ReadonlyArray<readonly [value: string, label: string]> }) =>
  choices.map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
