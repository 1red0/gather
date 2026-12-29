import { googleEnabled, startTrip } from "@/server/auth/google";
import { pathAfterSignIn, withNext } from "@/shared/domain/paths";
import { redirectTo, respondWith } from "@/server/http";

/**
 * Send the browser to Google to sign in
 *
 * To open in a browser, not to call.
 *
 * @operationId startGoogleSignIn
 * @tag Google
 * @auth none
 * @query googleSignInQuery
 * @response 303
 * @responseDescription On to another page.
 * @responseSet invalid
 */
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
