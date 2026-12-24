/** The loading screen (src/loader.html, inlined in the page): real progress, a frame to paint after each step. */
type Loader = { set(v: number): void; done(then?: () => void): void };
const loader = (window as unknown as { jalonLoader?: Loader }).jalonLoader;
export const loadStep = (v: number) =>
  new Promise<void>((r) => {
    loader?.set(v);
    requestAnimationFrame(() => setTimeout(r, 0));
  });
/** After the first frame is on screen: the van drives off, the screen fades, `then` (the countdown) starts. */
export const loadDone = (then?: () => void) => requestAnimationFrame(() => requestAnimationFrame(() => (loader ? loader.done(then) : then?.())));
