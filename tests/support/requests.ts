/** What the app sent out with fetch(), as a test's stand-in for it sees it. */
export function sentText(init: RequestInit | undefined): string {
  if (typeof init?.body !== "string") throw new Error("The request was sent without a text");
  return init.body;
}

export const sentJson = (init: RequestInit | undefined) => JSON.parse(sentText(init));
