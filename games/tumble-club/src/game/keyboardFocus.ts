/** Leave actual focused native controls to the browser keyboard semantics.
 * Canvas/body shortcuts remain game input. Keyup handling in Game still
 * releases a previously held gameplay key even after focus has moved here. */
export function isNativeControl(target:EventTarget|null){
  return !!(target as Element|null)?.closest?.("button,select,input,textarea,a[href],[contenteditable]:not([contenteditable=false]),[role=button]");
}
