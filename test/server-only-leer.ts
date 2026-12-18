// Ersatz für das Paket „server-only“ in Vitest: Im Browser-Build verhindert es, dass Server-Code ankommt; in Tests
// (reines Node) ist das nicht nötig und würde nur einen Fehler werfen.
export {};
