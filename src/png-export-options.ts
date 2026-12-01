export interface PngExportOptions {
	signal?: AbortSignal;
	/** Called with the completed fraction, from 0 to 1. */
	onProgress?: (fraction: number) => void;
}
