import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { resetPrefsMemory } from "@/lib/prefs";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}
// UI SDK development warnings fail the test (NFR-MAINT-010 AC4).
globalThis.__UI_SDK_STRICT__ = true;

// jsdom gaps UI SDK needs filled; assigned, not `??=`, because jsdom has partial versions.
const noop = () => undefined;
HTMLElement.prototype.showPopover = noop;
HTMLElement.prototype.hidePopover = noop;
Element.prototype.getAnimations = () => [];
Element.prototype.scrollIntoView = noop;
Element.prototype.checkVisibility = () => true;
Element.prototype.getClientRects = () => [] as unknown as DOMRectList;
document.elementFromPoint = () => null;
document.elementsFromPoint = () => [];
if (!("ResizeObserver" in globalThis)) {
  globalThis.ResizeObserver = class {
    observe = noop;
    unobserve = noop;
    disconnect = noop;
  };
}
document.head.append(
  Object.assign(document.createElement("style"), {
    textContent: "[popover] { display: block !important }",
  }),
);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute("data-theme");
  window.localStorage.clear();
  resetPrefsMemory();
});

if (!(window as Partial<Window>).matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}
