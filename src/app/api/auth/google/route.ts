import { googleEnabled, startTrip } from "@/lib/auth/google";
import { pathAfterSignIn } from "@/lib/domain/paths";
import { redirectTo, respondWith } from "@/lib/http";

/** Sends the browser to Google to sign in; Google sends it back to ./callback. `next` is where to go after that. */
export function GET(request: Request) {
  return respondWith(
    async () => {
      if (!googleEnabled()) return redirectTo("/login?google=failed");
      const next = pathAfterSignIn(new URL(request.url).searchParams.get("next"));
      return redirectTo(await startTrip(request, { next, linkTo: null }));
    },
    { public: true },
  );
}
