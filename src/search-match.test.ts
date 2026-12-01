import { expect, it } from "vitest";
import { findMatches, matchesQuery, nextIndex, resultLabel } from "./search-match";

const item = (text: string, x: number, y: number) => ({ text, rect: { x, y, width: 10, height: 5 } });

it("matches case-insensitively on substrings and collapses whitespace", () => {
	expect(matchesQuery("PlayerController", "controller")).toBe(true);
	expect(matchesQuery("Player   Controller", "player controller")).toBe(true);
	expect(matchesQuery("Player", "enemy")).toBe(false);
	expect(matchesQuery("Player", "  ")).toBe(false);
});

it("orders matches top to bottom, then left to right", () => {
	const found = findMatches([item("b Foo", 50, 20), item("c Foo", 5, 20), item("a Foo", 90, 0), item("Bar", 0, 0)], "foo");
	expect(found.map(match => match.text)).toEqual(["a Foo", "c Foo", "b Foo"]);
});

it("wraps navigation in both directions", () => {
	expect(nextIndex(2, 3, 1)).toBe(0);
	expect(nextIndex(0, 3, -1)).toBe(2);
	expect(nextIndex(-1, 0, 1)).toBe(-1);
});

it("describes the result count", () => {
	expect(resultLabel(1, 7, "a")).toBe("2 of 7");
	expect(resultLabel(-1, 0, "a")).toBe("No results");
	expect(resultLabel(-1, 0, "")).toBe("");
});
