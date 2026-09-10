import { useEffect } from "react";

/**
 * Safety net for stuck pop-ups.
 *
 * Radix sets `pointer-events: none` on <body> (and locks scrolling) while a
 * modal is open, and removes it on close. If a dialog unmounts mid-animation
 * (route change, error, fast open/close), the cleanup can be skipped and the
 * whole page becomes unclickable/unscrollable until a refresh.
 *
 * This watches the body and clears those styles whenever no overlay is
 * actually open. It never touches them while a real dialog is on screen.
 */
const hasOpenOverlay = () =>
  document.querySelector(
    '[data-state="open"][role="dialog"], [data-state="open"][role="alertdialog"], [data-radix-popper-content-wrapper] [data-state="open"]',
  ) !== null;

const unstick = () => {
  if (hasOpenOverlay()) return;
  const body = document.body;
  if (body.style.pointerEvents === "none") body.style.pointerEvents = "";
  if (body.hasAttribute("data-scroll-locked")) body.removeAttribute("data-scroll-locked");
  if (body.style.overflow === "hidden" && !hasOpenOverlay()) body.style.overflow = "";
};

const OverlayUnsticker = () => {
  useEffect(() => {
    const observer = new MutationObserver(() => {
      // Run after Radix finishes its own DOM work for this frame.
      requestAnimationFrame(unstick);
    });

    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["style", "data-scroll-locked"],
      childList: true,
    });

    const interval = window.setInterval(unstick, 1000);

    return () => {
      observer.disconnect();
      window.clearInterval(interval);
    };
  }, []);

  return null;
};

export default OverlayUnsticker;
