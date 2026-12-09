import { bindings, defineConfig } from "cf/config";

export default defineConfig(({ mode }) => ({
	worker: {
		name: "layerhouse",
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
			...(mode === "development" ? {
				ACCESS_DEV_USER: bindings.secret(),
				SERVER_VISION_WITHOUT_ACCESS: bindings.secret(),
				CREDENTIALS_KEK: bindings.secret(),
				OPENAI_API_KEY: bindings.secret(),
				OPENAI_BASE_URL: bindings.secret(),
				VISION_MODEL: bindings.secret(),
				ANTHROPIC_API_KEY: bindings.secret(),
				ANTHROPIC_VISION_MODEL: bindings.secret(),
			} : {}),
			ACCESS_TEAM_DOMAIN: bindings.text("rdmcrew.cloudflareaccess.com"),
			ACCESS_AUD: bindings.text("5f530df869142919006d01016eb5c94a28bc30a3eb9dd255861c75f4d21c0b5d"),
			ACCESS_ALLOWED_EMAIL: bindings.text("ed@rainyday.media"),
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
}));
