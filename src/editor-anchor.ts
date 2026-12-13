import { EditorView } from "@codemirror/view";
import { anchorStep } from "./anchor-step";

export interface EditorAnchor {
	line: number;
	offset: number;
}

const pinDuration = 2000;
const userInput = ["pointerdown", "touchstart", "wheel", "keydown"] as const;

export function editorOf(element: HTMLElement): EditorView | null {
	const root = element.closest<HTMLElement>(".cm-editor");
	return root ? EditorView.findFromDOM(root) : null;
}

function lineOffset(view: EditorView, line: number): number | undefined {
	if (line < 1 || line > view.state.doc.lines) {
		return undefined;
	}
	const from = view.state.doc.line(line).from;
	if (from < view.viewport.from || from > view.viewport.to) {
		return undefined;
	}
	return view.lineBlockAt(from).top + view.documentTop - view.scrollDOM.getBoundingClientRect().top;
}

/** Where the block that contains `element` sits on screen, by its first source line. */
export function editorAnchor(view: EditorView, element: HTMLElement): EditorAnchor | undefined {
	const line = view.state.doc.lineAt(view.posAtDOM(element)).number;
	const offset = lineOffset(view, line);
	return offset === undefined ? undefined : { line, offset };
}

/** Keeps the anchored line at its offset while the editor settles, until the user touches it or time runs out. */
export function pinAnchor(view: EditorView, anchor: EditorAnchor): void {
	const win = view.dom.win;
	const start = win.performance.now();
	let frame = 0;
	const stop = () => {
		win.cancelAnimationFrame(frame);
		for (const type of userInput) {
			view.scrollDOM.removeEventListener(type, stop);
		}
	};
	for (const type of userInput) {
		view.scrollDOM.addEventListener(type, stop, { passive: true });
	}
	const tick = () => {
		if (!view.dom.isConnected || win.performance.now() - start > pinDuration || anchor.line > view.state.doc.lines) {
			stop();
			return;
		}
		const step = anchorStep(lineOffset(view, anchor.line), anchor.offset);
		if (step.kind === "scroll") {
			view.scrollDOM.scrollTop += step.by;
		} else if (step.kind === "reveal") {
			const from = view.state.doc.line(anchor.line).from;
			view.dispatch({ effects: EditorView.scrollIntoView(from, { y: "start", yMargin: Math.max(0, anchor.offset) }) });
		}
		frame = win.requestAnimationFrame(tick);
	};
	frame = win.requestAnimationFrame(tick);
}
