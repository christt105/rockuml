export function pngProgressText(fraction: number): string {
	const percent = Math.min(100, Math.max(0, Math.floor(fraction * 100)));
	return fraction > 0 ? `Preparing PNG… ${percent}%` : "Preparing PNG…";
}
