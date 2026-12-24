import { describe, expect, it } from "vitest";
import { ToolbarReveal } from "./toolbar-reveal";

function diagram() {
	const classes = new Set<string>();
	const element = {
		classList: { add: (name: string) => classes.add(name), remove: (name: string) => classes.delete(name) },
	};
	return { target: { closest: () => element } as unknown as EventTarget, revealed: () => classes.has("is-revealed") };
}

const outside = { closest: () => null } as unknown as EventTarget;

describe("ToolbarReveal", () => {
	it("reveals the toolbar of the tapped diagram and keeps it on further taps", () => {
		const reveal = new ToolbarReveal();
		const first = diagram();
		expect(first.revealed()).toBe(false);
		reveal.tap(first.target);
		reveal.tap(first.target);
		expect(first.revealed()).toBe(true);
	});

	it("hides it when the tap lands outside any diagram", () => {
		const reveal = new ToolbarReveal();
		const first = diagram();
		reveal.tap(first.target);
		reveal.tap(outside);
		expect(first.revealed()).toBe(false);
	});

	it("moves to another diagram", () => {
		const reveal = new ToolbarReveal();
		const first = diagram();
		const second = diagram();
		reveal.tap(first.target);
		reveal.tap(second.target);
		expect([first.revealed(), second.revealed()]).toEqual([false, true]);
	});

	it("ignores targets that are not elements", () => {
		const reveal = new ToolbarReveal();
		const first = diagram();
		reveal.tap(first.target);
		reveal.tap(null);
		expect(first.revealed()).toBe(false);
	});

	it("hides on demand", () => {
		const reveal = new ToolbarReveal();
		const first = diagram();
		reveal.tap(first.target);
		reveal.hide();
		expect(first.revealed()).toBe(false);
	});
});
