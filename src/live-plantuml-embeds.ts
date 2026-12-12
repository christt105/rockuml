import { type EditorView } from "@codemirror/view";
import { Component, editorInfoField } from "obsidian";
import type { PlantUmlEmbeds } from "./plantuml-embeds";

export class LivePlantUmlEmbeds {
	private readonly owner = new Component();

	constructor(editor: EditorView, embeds: PlantUmlEmbeds) {
		this.owner.load();
		void embeds.watch(editor.contentDOM, () => editor.state.field(editorInfoField, false)?.file?.path, this.owner);
	}

	destroy(): void {
		this.owner.unload();
	}
}
