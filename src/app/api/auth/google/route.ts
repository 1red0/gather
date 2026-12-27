import { googleEnabled, startTrip } from "@/lib/auth/google";
import { pathAfterSignIn, withNext } from "@/lib/domain/paths";
import { redirectTo, respondWith } from "@/lib/http";

/** Sends the browser to Google to sign in; Google sends it back to ./callback. `next` is where to go after that. */
export function GET(request: Request) {
  return respondWith(
    async () => {
      // Read first: a route that answers without looking at the request is kept from the build.
      const next = pathAfterSignIn(new URL(request.url).searchParams.get("next"));
      if (!googleEnabled()) return redirectTo(withNext("/login?google=failed", next));
      return redirectTo(await startTrip(request, { next, purpose: "sign-in", userId: null }));
    },
    { public: true },
  );
}
