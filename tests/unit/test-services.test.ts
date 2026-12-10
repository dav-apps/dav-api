import { afterEach, expect, it, vi } from "vitest"
import { getTestDatabaseUrl } from "../../scripts/test-services.mjs"

afterEach(() => vi.unstubAllEnvs())

it("ignores deployment URLs and defaults to isolated local services", () => {
	vi.stubEnv("DATABASE_URL", "postgresql://production/production")
	vi.stubEnv("TEST_DATABASE_URL", undefined)
	expect(getTestDatabaseUrl()).toBe(
		"postgresql://dav_test:dav_test@127.0.0.1:55434/dav_test"
	)
})

it.each([
	"postgresql://dav_test:dav_test@remote/dav_test",
	"postgresql://dav_test:dav_test@127.0.0.1/production",
	"postgresql://postgres:dav_test@127.0.0.1/dav_test",
	"postgresql://dav_test:wrong@127.0.0.1/dav_test",
	"postgresql://dav_test:dav_test@127.0.0.1/dav_test?schema=public",
	"postgresql://dav_test:dav_test@127.0.0.1/dav_test#fragment",
	"https://dav_test:dav_test@localhost/dav_test",
	"not a URL"
])("rejects unsafe database target %s", value =>
	expect(() => getTestDatabaseUrl(value)).toThrow()
)

it("allows explicitly configured local test ports", () => {
	expect(
		getTestDatabaseUrl(
			"postgresql://dav_test:dav_test@localhost:55435/dav_test"
		)
	).toContain(":55435/")
})
