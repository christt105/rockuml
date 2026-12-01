import type { Scope } from "obsidian";
import type { DiagramCanvas } from "./diagram-canvas";

export function registerSearchKeys(scope: Scope, canvas: () => DiagramCanvas | undefined, passThrough: () => boolean = () => false): void {
	scope.register(["Mod"], "f", () => {
		const target = canvas();
		if (!target || passThrough()) {
			return true;
		}
		target.openSearch();
		return false;
	});
	scope.register([], "Escape", () => (canvas()?.closeSearch() ? false : true));
}
