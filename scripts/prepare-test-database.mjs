import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { getTestDatabaseUrl } from "./test-services.mjs"

// Validate the target before allowing schema changes. Never use DATABASE_URL.
const databaseUrl = getTestDatabaseUrl()
const result = spawnSync(
	process.execPath,
	[
		fileURLToPath(
			new URL("../node_modules/prisma/build/index.js", import.meta.url)
		),
		"db",
		"push"
	],
	{
		cwd: fileURLToPath(new URL("..", import.meta.url)),
		env: { ...process.env, DATABASE_URL: databaseUrl },
		stdio: "inherit"
	}
)
if (result.error) throw result.error
process.exit(result.status ?? 1)
