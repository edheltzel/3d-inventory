import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "3d-inventory",
		compatibilityDate: "2026-11-19",
		entrypoint: "./src/worker/index.ts",
		observability: {
			enabled: true,
			traces: {
				enabled: true,
			},
		},
		assets: {
			notFoundHandling: "single-page-application",
			runWorkerFirst: ["/api/*"],
		},
		env: {
			VISION_PROVIDER: bindings.text("auto"),
			DB: bindings.d1({
				name: "3d-inventory-db",
				id: "a97d7e83-e3d8-4bb3-87bb-f6b54493ef41",
			}),
			CACHE: bindings.kv({
				id: "8d4c7f66092545f6be488acbcbfacf22",
			}),
			PHOTOS: bindings.r2({
				name: "3d-inventory-photos",
			}),
		},
	},
});
