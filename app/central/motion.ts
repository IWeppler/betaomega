// The hover and press layer of the central host's pages (the start page, the profile and its pages per app), one set of classes so every card,
// photo, button and link answers the pointer the same way. Tailwind's `hover:` applies only where the device can hover, so a phone never keeps a
// stuck state; keyboard focus shows the same state. Only translate, scale and colours move, never the size of anything. Hover in is a little
// slower than hover out (150/120 ms; photographs 700/450 ms) and a press is quicker (90 ms). Under reduced motion the base rule of globals.css
// turns every transition off, so the states change at once.

/**
 * The frame of a photograph in a linked card (the link carries `group`). The card itself stays still: only the picture moves, inside this frame.
 * `isolate` and `transform-gpu` give the frame its own layer, so its rounded corners keep clipping the picture while it scales (without them the
 * browser drops the clip during the transition and the corners flash square).
 */
export const photoFrame = "relative isolate transform-gpu overflow-hidden";

/** A photograph inside `photoFrame`: grows to 1.05 when its card is hovered or focused. Never dims. */
export const zoomPhoto =
  "transition-transform duration-450 ease-standard will-change-transform group-hover:scale-105 group-hover:duration-700 group-focus-visible:scale-105";

/** A button or a button-like link: steps up 1px on hover and sinks 1px, at .985 of its size (the press of the motion rules), while pressed. Pairs with its own colour change. */
export const stepButton =
  "transition duration-120 ease-standard hover:-translate-y-px hover:duration-150 focus-visible:-translate-y-px active:translate-y-px active:scale-[.985] active:duration-90";

/** An arrow beside a link's words: moves 3px its way when the link is hovered. */
export const nudgeArrow = "transition-transform duration-120 ease-standard group-hover:translate-x-0.75 group-hover:duration-150";

/** The arrow of a «back» link: moves 3px to the left when the link is hovered. */
export const nudgeBack = "transition-transform duration-120 ease-standard group-hover:-translate-x-0.75 group-hover:duration-150";

/** The arrow of a link that leaves for another site (up and to the right): moves 3px that way when the link is hovered. */
export const nudgeOut =
  "transition-transform duration-120 ease-standard group-hover:translate-x-0.75 group-hover:-translate-y-0.75 group-hover:duration-150";
