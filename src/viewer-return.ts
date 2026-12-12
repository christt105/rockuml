import { type App, MarkdownView, type WorkspaceLeaf } from "obsidian";
import { type EditorAnchor, editorOf, pinAnchor } from "./editor-anchor";

interface PendingReturn {
	path: string;
	anchor: EditorAnchor;
}

/**
 * Brings a Live Preview note back to the diagram that was opened in the viewer of the same leaf.
 * CodeMirror restores the saved line against estimated block heights, so the note lands elsewhere.
 */
export class ViewerReturn {
	private readonly pending = new Map<WorkspaceLeaf, PendingReturn>();

	constructor(private readonly app: App, private readonly viewerType: string) {}

	remember(leaf: WorkspaceLeaf, path: string, anchor: EditorAnchor): void {
		this.pending.set(leaf, { path, anchor });
	}

	onLayoutChange(): void {
		for (const [leaf, { path, anchor }] of this.pending) {
			const view = leaf.view;
			if (view.getViewType() === this.viewerType) {
				continue;
			}
			this.pending.delete(leaf);
			if (view instanceof MarkdownView && view.file?.path === path && view.getMode() === "source") {
				const editor = editorOf(view.contentEl.querySelector<HTMLElement>(".cm-content") ?? view.contentEl);
				if (editor) {
					pinAnchor(editor, anchor);
				}
			}
		}
	}
}
