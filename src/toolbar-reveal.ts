const diagramSelector = ":is(.mermaid, .rockuml-plantuml):has(> .rockuml-toolbar)";
const revealedClass = "is-revealed";

export class ToolbarReveal {
	private revealed?: Element;

	tap(target: EventTarget | null): void {
		const diagram = (target as Partial<Element> | null)?.closest?.(diagramSelector) ?? undefined;
		if (diagram !== this.revealed) {
			this.hide();
			this.revealed = diagram;
		}
		diagram?.classList.add(revealedClass);
	}

	hide(): void {
		this.revealed?.classList.remove(revealedClass);
		this.revealed = undefined;
	}
}
