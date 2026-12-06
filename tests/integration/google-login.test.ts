import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from "vitest"
import { createIntegrationApp } from "../helpers/integration.js"
import {
	seedTenants,
	developerToken,
	fixturePassword
} from "../helpers/fixtures.js"
import type {
	GoogleIdentity,
	GoogleIdTokenVerifier
} from "../../src/utils/googleAuth.js"

// Real signature checks are covered by tests/unit/googleAuth.test.ts
const googleTokens = new Map<string, GoogleIdentity>()
const googleIdTokenVerifier: GoogleIdTokenVerifier = {
	async verify(idToken) {
		const identity = googleTokens.get(idToken)
		if (identity == null) throw new Error("Invalid token")
		return identity
	}
}

let harness: Awaited<ReturnType<typeof createIntegrationApp>>
let tenants: Awaited<ReturnType<typeof seedTenants>>
const login = `mutation($token: String!, $app: Int!, $key: String!) {
	createSessionWithGoogle(idToken: $token, appId: $app, apiKey: $key, deviceName: "A very long device name that will be cut") {
		accessToken websiteAccessToken
	}
}`
const retrieve = "{ retrieveUser { id email firstName confirmed } }"

beforeAll(async () => {
	harness = await createIntegrationApp({ googleIdTokenVerifier })
})
beforeEach(async () => {
	googleTokens.clear()
	await harness.reset()
	tenants = await seedTenants(harness.prisma)
})
afterEach(async () => {
	await harness.reset()
})
afterAll(async () => {
	await harness?.close()
})

function googleToken(identity: Partial<GoogleIdentity> = {}) {
	const token = `token-${googleTokens.size}`
	googleTokens.set(token, {
		sub: "google-user-1",
		email: "ada@example.test",
		emailVerified: true,
		firstName: "Ada",
		...identity
	})
	return token
}

async function loginWithGoogle(
	token: string,
	options: { app?: "app" | "website"; authorization?: string } = {}
) {
	const app = tenants[options.app ?? "app"]
	return await harness.execute(
		login,
		{
			token,
			app: Number(app.id),
			key: (options.app == "website" ? tenants.admin : tenants.dev).apiKey
		},
		options.authorization ?? developerToken(tenants.admin)
	)
}

function sessionResult(response: Awaited<ReturnType<typeof loginWithGoogle>>) {
	expect(response.errors).toBeUndefined()
	return response.data.createSessionWithGoogle as {
		accessToken: string
		websiteAccessToken: string | null
	}
}

it("creates a confirmed user without password and app and website sessions", async () => {
	const result = sessionResult(await loginWithGoogle(googleToken()))
	const user = await harness.execute(retrieve, {}, result.accessToken)
	expect(user.errors).toBeUndefined()
	expect(user.data.retrieveUser).toMatchObject({
		email: "ada@example.test",
		firstName: "Ada",
		confirmed: true
	})

	const stored = await harness.prisma.user.findFirst({
		where: { email: "ada@example.test" },
		include: { userIdentities: true, sessions: true }
	})
	expect(stored.password).toBeNull()
	expect(stored.userIdentities).toMatchObject([
		{
			provider: "google",
			providerUserId: "google-user-1",
			email: "ada@example.test"
		}
	])
	expect(stored.sessions.map(s => s.appId).sort()).toEqual(
		[tenants.app.id, tenants.website.id].sort()
	)
	expect(stored.sessions[0].deviceName).toHaveLength(30)
	expect(harness.dependencies.resend.emails.send).not.toHaveBeenCalled()
})

it("creates only a website session for the website", async () => {
	const result = sessionResult(
		await loginWithGoogle(googleToken(), { app: "website" })
	)
	expect(result.websiteAccessToken).toBeNull()
})

it("logs in the linked user again, even with a changed email", async () => {
	const first = sessionResult(await loginWithGoogle(googleToken()))
	const second = sessionResult(
		await loginWithGoogle(
			googleToken({ email: "new@example.test", emailVerified: false })
		)
	)
	const users = await harness.prisma.user.findMany({
		include: { userIdentities: true }
	})
	const linked = users.filter(u => u.userIdentities.length > 0)
	expect(linked).toHaveLength(1)
	expect(linked[0].userIdentities[0].email).toBe("new@example.test")
	expect(linked[0].email).toBe("ada@example.test")
	for (const token of [first.accessToken, second.accessToken]) {
		expect(
			(await harness.execute(retrieve, {}, token)).data.retrieveUser
		).toMatchObject({ id: Number(linked[0].id) })
	}
})

it("links a confirmed user with the same email and keeps the password", async () => {
	const { owner } = tenants
	const result = sessionResult(
		await loginWithGoogle(googleToken({ email: owner.email.toUpperCase() }))
	)
	expect(
		(await harness.execute(retrieve, {}, result.accessToken)).data
			.retrieveUser
	).toMatchObject({ id: Number(owner.id) })
	expect(
		await harness.prisma.userIdentity.count({ where: { userId: owner.id } })
	).toBe(1)

	// The password login still works
	const passwordLogin = await harness.execute(
		`mutation($email: String!, $password: String!, $app: Int!, $key: String!) {
			createSession(email: $email, password: $password, appId: $app, apiKey: $key) { accessToken }
		}`,
		{
			email: owner.email,
			password: fixturePassword,
			app: Number(tenants.app.id),
			key: tenants.dev.apiKey
		},
		developerToken(tenants.admin)
	)
	expect(passwordLogin.errors).toBeUndefined()
})

it("takes an unconfirmed user over and removes the password and sessions", async () => {
	const unconfirmed = await tenants.make.user({
		email: "taken@example.test",
		confirmed: false,
		emailConfirmationToken: "confirm",
		newPassword: "pending"
	})
	const oldSession = await tenants.make.session(unconfirmed.id, tenants.app.id)

	const result = sessionResult(
		await loginWithGoogle(googleToken({ email: "taken@example.test" }))
	)
	const user = await harness.prisma.user.findUnique({
		where: { id: unconfirmed.id },
		include: { sessions: true }
	})
	expect(user).toMatchObject({
		confirmed: true,
		password: null,
		emailConfirmationToken: null,
		newPassword: null
	})
	expect(user.sessions.map(s => s.token)).not.toContain(oldSession.token)
	expect(user.sessions.map(s => s.token)).toContain(result.accessToken)
})

it("rejects a user without password at the password login", async () => {
	sessionResult(await loginWithGoogle(googleToken()))
	const response = await harness.execute(
		`mutation($app: Int!, $key: String!) {
			createSession(email: "ada@example.test", password: "anything", appId: $app, apiKey: $key) { accessToken }
		}`,
		{ app: Number(tenants.app.id), key: tenants.dev.apiKey },
		developerToken(tenants.admin)
	)
	expect(response.errors?.[0].extensions.code).toBe("PASSWORD_INCORRECT")
})

it("falls back to the email for an unusable first name", async () => {
	const result = sessionResult(
		await loginWithGoogle(
			googleToken({
				firstName: "A",
				email: "grace.hopper.navy.admiral@example.test"
			})
		)
	)
	expect(
		(await harness.execute(retrieve, {}, result.accessToken)).data
			.retrieveUser
	).toMatchObject({ firstName: "grace.hopper.navy.ad" })
})

it("handles concurrent first logins with one user", async () => {
	const results = await Promise.all([
		loginWithGoogle(googleToken()),
		loginWithGoogle(googleToken())
	])
	results.forEach(sessionResult)
	expect(await harness.prisma.userIdentity.count()).toBe(1)
	expect(
		await harness.prisma.user.count({ where: { email: "ada@example.test" } })
	).toBe(1)
})

it.each([
	[
		"an invalid token",
		"GOOGLE_ID_TOKEN_INVALID",
		() => "unknown",
		{ developer: false }
	],
	[
		"an unverified email",
		"GOOGLE_EMAIL_NOT_VERIFIED",
		() => googleToken({ emailVerified: false }),
		{ developer: false }
	],
	[
		"a missing email",
		"GOOGLE_EMAIL_NOT_VERIFIED",
		() => googleToken({ email: null }),
		{ developer: false }
	],
	[
		"another developer",
		"ACTION_NOT_ALLOWED",
		() => googleToken(),
		{ developer: true }
	]
])("rejects %s without changes", async (_name, code, token, options) => {
	const before = {
		users: await harness.prisma.user.count(),
		sessions: await harness.prisma.session.count()
	}
	const response = await loginWithGoogle(token(), {
		authorization: options.developer ? developerToken(tenants.dev) : undefined
	})
	expect(response.errors?.[0].extensions.code).toBe(code)
	expect({
		users: await harness.prisma.user.count(),
		sessions: await harness.prisma.session.count()
	}).toEqual(before)
	expect(await harness.prisma.userIdentity.count()).toBe(0)
})

it("is not available without a configured verifier", async () => {
	const unconfigured = await createIntegrationApp({
		googleIdTokenVerifier: undefined
	})
	try {
		const response = await unconfigured.execute(
			login,
			{
				token: googleToken(),
				app: Number(tenants.app.id),
				key: tenants.dev.apiKey
			},
			developerToken(tenants.admin)
		)
		expect(response.errors?.[0].extensions.code).toBe(
			"GOOGLE_LOGIN_NOT_AVAILABLE"
		)
	} finally {
		await unconfigured.close()
	}
})
