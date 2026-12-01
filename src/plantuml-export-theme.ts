import type { ExportTheme } from "./settings/rockuml-settings";

export const plantUmlDarkTheme = "cyborg-outline";

const start = /^([\t ]*@start\w+[^\r\n]*)(\r?\n|$)/gim;
const declared = /^[\t ]*!theme\b/im;

export function isDarkExport(theme: ExportTheme, noteIsDark: boolean): boolean {
	return theme === "dark" || (theme === "note" && noteIsDark);
}

/** Injects the dark `!theme` directive after each `@start` line, or at the top when the source has none. Returns the source unchanged when it already declares a theme. */
export function darkPlantUmlSource(source: string): string {
	if (declared.test(source)) {
		return source;
	}
	const directive = `!theme ${plantUmlDarkTheme}`;
	if (!/^[\t ]*@start\w+/im.test(source)) {
		return `${directive}\n${source}`;
	}
	return source.replace(start, (_, line: string, newline: string) => `${line}${newline || "\n"}${directive}${newline}`);
}
