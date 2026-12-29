/** The app's name with its mark. */
export const BrandName = () => (
  <>
    <span className="brand-mark" aria-hidden="true">
      G
    </span>
    <span className="brand-name">
      gather<span>.</span>
    </span>
  </>
);

/** The same at the top of a card, on the pages open to everyone. */
export const CardBrand = () => (
  <div className="brand login-brand">
    <BrandName />
  </div>
);
