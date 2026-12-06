import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	expect,
	it,
	vi
} from "vitest"
import { createIntegrationApp } from "../helpers/integration.js"
import {
	seedTenants,
	developerToken,
	fixturePassword
} from "../helpers/fixtures.js"
import type {
	IdTokenIdentity,
	IdTokenVerifier
} from "../../src/utils/idTokens.js"

type Provider = "GOOGLE" | "APPLE"

// Real signature checks are covered by tests/unit/idTokens.test.ts
const idTokens = new Map<
	string,
	{ provider: Provider; identity: IdTokenIdentity; nonce?: string }
>()

function fakeVerifier(provider: Provider): IdTokenVerifier {
	return {
		async verify(idToken, nonce) {
			const token = idTokens.get(idToken)
			if (token?.provider != provider) throw new Error("Invalid token")
			if (nonce != null && token.nonce != nonce)
				throw new Error("Wrong nonce")
			return token.identity
		}
	}
}

let harness: Awaited<ReturnType<typeof createIntegrationApp>>
let tenants: Awaited<ReturnType<typeof seedTenants>>
const login = `mutation($provider: IdentityProvider!, $token: String!, $nonce: String, $firstName: String, $app: Int!, $key: String!) {
	createSessionWithIdentityProvider(provider: $provider, idToken: $token, nonce: $nonce, firstName: $firstName, appId: $app, apiKey: $key, deviceName: "A very long device name that will be cut") {
		accessToken websiteAccessToken
	}
}`
const link = `mutation($provider: IdentityProvider!, $token: String!, $nonce: String) {
	createUserIdentity(provider: $provider, idToken: $token, nonce: $nonce) { id provider email }
}`
const retrieve = "{ retrieveUser { id email firstName confirmed } }"

beforeAll(async () => {
	harness = await createIntegrationApp({
		googleIdTokenVerifier: fakeVerifier("GOOGLE"),
		appleIdTokenVerifier: fakeVerifier("APPLE")
	})
})
beforeEach(async () => {
	idTokens.clear()
	await harness.reset()
	tenants = await seedTenants(harness.prisma)
})
afterEach(async () => {
	await harness.reset()
})
afterAll(async () => {
	await harness?.close()
})

function idToken(
	identity: Partial<IdTokenIdentity> = {},
	options: { provider?: Provider; nonce?: string } = {}
) {
	const token = `token-${idTokens.size}`
	idTokens.set(token, {
		provider: options.provider ?? "GOOGLE",
		nonce: options.nonce,
		identity: {
			sub: "user-1",
			email: "ada@example.test",
			emailVerified: true,
			firstName: "Ada",
			pictureUrl: null,
			...identity
		}
	})
	return token
}

async function loginWith(
	token: string,
	options: {
		provider?: Provider
		nonce?: string
		firstName?: string
		app?: "app" | "website"
		authorization?: string
	} = {}
) {
	const app = tenants[options.app ?? "app"]
	return await harness.execute(
		login,
		{
			provider: options.provider ?? "GOOGLE",
			token,
			nonce: options.nonce,
			firstName: options.firstName,
			app: Number(app.id),
			key: (options.app == "website" ? tenants.admin : tenants.dev).apiKey
		},
		options.authorization ?? developerToken(tenants.admin)
	)
}

function sessionResult(response: Awaited<ReturnType<typeof loginWith>>) {
	expect(response.errors).toBeUndefined()
	return response.data.createSessionWithIdentityProvider as {
		accessToken: string
		websiteAccessToken: string | null
	}
}

it("creates a confirmed user without password and app and website sessions", async () => {
	const result = sessionResult(await loginWith(idToken()))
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
			provider: "GOOGLE",
			providerUserId: "user-1",
			email: "ada@example.test"
		}
	])
	expect(stored.sessions.map(s => s.appId).sort()).toEqual(
		[tenants.app.id, tenants.website.id].sort()
	)
	expect(stored.sessions[0].deviceName).toHaveLength(30)
	expect(harness.dependencies.resend.emails.send).not.toHaveBeenCalled()
})

it("stores the provider as its database value", async () => {
	sessionResult(await loginWith(idToken()))
	const rows = await harness.prisma.$queryRaw<{ provider: string }[]>`
		SELECT provider::text FROM user_identities`
	expect(rows).toEqual([{ provider: "GOOGLE" }])
})

it("creates only a website session for the website", async () => {
	const result = sessionResult(await loginWith(idToken(), { app: "website" }))
	expect(result.websiteAccessToken).toBeNull()
})

it("logs in the linked user again, even with a changed email", async () => {
	const first = sessionResult(await loginWith(idToken()))
	const second = sessionResult(
		await loginWith(
			idToken({ email: "new@example.test", emailVerified: false })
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
		await loginWith(idToken({ email: owner.email.toUpperCase() }))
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
		await loginWith(idToken({ email: "taken@example.test" }))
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
	sessionResult(await loginWith(idToken()))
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
		await loginWith(
			idToken({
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
		loginWith(idToken()),
		loginWith(idToken())
	])
	results.forEach(sessionResult)
	expect(await harness.prisma.userIdentity.count()).toBe(1)
	expect(
		await harness.prisma.user.count({ where: { email: "ada@example.test" } })
	).toBe(1)
})

it("creates a user with Apple and the first name of the client", async () => {
	const token = idToken(
		{ email: "abc@privaterelay.appleid.com", firstName: null },
		{ provider: "APPLE", nonce: "nonce-1" }
	)
	const result = sessionResult(
		await loginWith(token, {
			provider: "APPLE",
			nonce: "nonce-1",
			firstName: "Grace"
		})
	)
	expect(
		(await harness.execute(retrieve, {}, result.accessToken)).data
			.retrieveUser
	).toMatchObject({
		email: "abc@privaterelay.appleid.com",
		firstName: "Grace"
	})
	expect(await harness.prisma.userIdentity.findFirst()).toMatchObject({
		provider: "APPLE",
		providerUserId: "user-1"
	})
})

it("keeps the same account id of Google and Apple apart", async () => {
	const google = sessionResult(await loginWith(idToken()))
	const apple = sessionResult(
		await loginWith(
			idToken({ email: "other@example.test" }, { provider: "APPLE" }),
			{ provider: "APPLE" }
		)
	)
	const ids = await Promise.all(
		[google, apple].map(
			async r =>
				(
					(await harness.execute(retrieve, {}, r.accessToken)).data
						.retrieveUser as { id: number }
				).id
		)
	)
	expect(ids[0]).not.toBe(ids[1])
	expect(await harness.prisma.userIdentity.count()).toBe(2)
})

it.each([
	["an invalid token", "ID_TOKEN_INVALID", () => "unknown", {}],
	[
		"a token of another provider",
		"ID_TOKEN_INVALID",
		() => idToken(),
		{ provider: "APPLE" as Provider }
	],
	[
		"a wrong nonce",
		"ID_TOKEN_INVALID",
		() => idToken({}, { nonce: "nonce-1" }),
		{ nonce: "nonce-2" }
	],
	[
		"an unverified email",
		"IDENTITY_EMAIL_NOT_VERIFIED",
		() => idToken({ emailVerified: false }),
		{}
	],
	[
		"a missing email",
		"IDENTITY_EMAIL_NOT_VERIFIED",
		() => idToken({ email: null }),
		{}
	],
	[
		"another developer",
		"ACTION_NOT_ALLOWED",
		() => idToken(),
		{ developer: true }
	]
])(
	"rejects %s without changes",
	async (
		_name,
		code,
		token,
		options: { provider?: Provider; nonce?: string; developer?: boolean }
	) => {
		const before = {
			users: await harness.prisma.user.count(),
			sessions: await harness.prisma.session.count()
		}
		const response = await loginWith(token(), {
			provider: options.provider,
			nonce: options.nonce,
			authorization: options.developer
				? developerToken(tenants.dev)
				: undefined
		})
		expect(response.errors?.[0].extensions.code).toBe(code)
		expect({
			users: await harness.prisma.user.count(),
			sessions: await harness.prisma.session.count()
		}).toEqual(before)
		expect(await harness.prisma.userIdentity.count()).toBe(0)
	}
)

it("is not available without a configured verifier", async () => {
	const unconfigured = await createIntegrationApp({
		googleIdTokenVerifier: undefined,
		appleIdTokenVerifier: undefined
	})
	try {
		for (const provider of ["GOOGLE", "APPLE"]) {
			const response = await unconfigured.execute(
				login,
				{
					provider,
					token: idToken({}, { provider: provider as Provider }),
					app: Number(tenants.app.id),
					key: tenants.dev.apiKey
				},
				developerToken(tenants.admin)
			)
			expect(response.errors?.[0].extensions.code).toBe(
				"IDENTITY_PROVIDER_NOT_AVAILABLE"
			)
		}
	} finally {
		await unconfigured.close()
	}
})

async function websiteSession(userId: bigint) {
	return (await tenants.make.session(userId, tenants.website.id)).token
}

it("links an account with another email to the logged in user", async () => {
	const { owner } = tenants
	const token = idToken(
		{ email: "abc@privaterelay.appleid.com" },
		{ provider: "APPLE", nonce: "nonce-1" }
	)
	const response = await harness.execute(
		link,
		{ provider: "APPLE", token, nonce: "nonce-1" },
		await websiteSession(owner.id)
	)
	expect(response.errors).toBeUndefined()
	expect(response.data.createUserIdentity).toMatchObject({
		provider: "APPLE",
		email: "abc@privaterelay.appleid.com"
	})

	// The next login with Apple finds the user, although the email differs
	const result = sessionResult(
		await loginWith(
			idToken(
				{ email: "abc@privaterelay.appleid.com" },
				{ provider: "APPLE" }
			),
			{
				provider: "APPLE"
			}
		)
	)
	expect(
		(await harness.execute(retrieve, {}, result.accessToken)).data
			.retrieveUser
	).toMatchObject({ id: Number(owner.id) })
})

it("links an account again to the same user without a new identity", async () => {
	const session = await websiteSession(tenants.owner.id)
	for (let i = 0; i < 2; i++) {
		const response = await harness.execute(
			link,
			{ provider: "GOOGLE", token: idToken({ emailVerified: false }) },
			session
		)
		expect(response.errors).toBeUndefined()
	}
	expect(await harness.prisma.userIdentity.count()).toBe(1)
})

it.each([
	["an account of another user", "USER_IDENTITY_ALREADY_LINKED", "website"],
	["a session of another app", "ACTION_NOT_ALLOWED", "app"]
])("does not link %s", async (_name, code, app) => {
	const { owner, other } = tenants
	await harness.prisma.userIdentity.create({
		data: { userId: other.id, provider: "GOOGLE", providerUserId: "user-1" }
	})
	const session =
		app == "website"
			? await websiteSession(owner.id)
			: (await tenants.make.session(owner.id, tenants.app.id)).token
	const response = await harness.execute(
		link,
		{
			provider: "GOOGLE",
			token: idToken({ sub: app == "website" ? "user-1" : "user-2" })
		},
		session
	)
	expect(response.errors?.[0].extensions.code).toBe(code)
	expect(
		await harness.prisma.userIdentity.count({ where: { userId: owner.id } })
	).toBe(0)
})

const png = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
	"base64"
)
const pictureUrl = "https://lh3.googleusercontent.com/a/picture=s96-c"

it("imports the Google profile picture for a new user", async () => {
	const http = vi.mocked(harness.dependencies.profileImageHttp.request)
	http.mockResolvedValue({ data: png })
	vi.mocked(harness.files.upload).mockResolvedValue("etag")

	sessionResult(await loginWith(idToken({ pictureUrl })))
	const user = await harness.prisma.user.findFirst({
		where: { email: "ada@example.test" },
		include: { userProfileImages: true }
	})
	expect(http).toHaveBeenCalledWith(
		expect.objectContaining({
			url: "https://lh3.googleusercontent.com/a/picture=s400-c",
			responseType: "arraybuffer",
			maxRedirects: 0
		})
	)
	expect(harness.files.upload).toHaveBeenCalledWith(
		`profileImages/${user.id}`,
		png,
		"image/png"
	)
	expect(user.userProfileImages).toMatchObject([
		{ ext: "png", mimeType: "image/png", etag: "etag" }
	])
})

it("does not import the picture for a linked or existing user", async () => {
	const http = vi.mocked(harness.dependencies.profileImageHttp.request)
	sessionResult(
		await loginWith(idToken({ pictureUrl, email: tenants.owner.email }))
	)
	sessionResult(
		await loginWith(idToken({ pictureUrl, email: tenants.owner.email }))
	)
	expect(http).not.toHaveBeenCalled()
	expect(await harness.prisma.userProfileImage.count()).toBe(0)
})

it.each([
	[
		"a failed download",
		() => Promise.reject(new Error("Network error")),
		pictureUrl
	],
	[
		"data that is no image",
		async () => ({ data: Buffer.from("no image") }),
		pictureUrl
	],
	[
		"a host other than Google",
		async () => ({ data: png }),
		"https://example.com/picture.png"
	]
])(
	"creates the user without picture after %s",
	async (_name, download, url) => {
		vi.spyOn(console, "error").mockImplementation(() => {})
		const http = vi.mocked(harness.dependencies.profileImageHttp.request)
		http.mockImplementation(download)

		const result = sessionResult(
			await loginWith(idToken({ pictureUrl: url }))
		)
		expect(result.accessToken).toBeTruthy()
		expect(harness.files.upload).not.toHaveBeenCalled()
		expect(await harness.prisma.userProfileImage.count()).toBe(0)
		if (url != pictureUrl) expect(http).not.toHaveBeenCalled()
	}
)
