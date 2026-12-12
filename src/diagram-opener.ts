import type { Diagram } from "./diagram";

/** Opens a diagram in the viewer. `origin` is the element the diagram was opened from. */
export type DiagramOpener = (diagram: Diagram, origin?: HTMLElement) => Promise<void>;
