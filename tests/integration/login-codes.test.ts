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
import { seedTenants, developerToken } from "../helpers/fixtures.js"

let harness: Awaited<ReturnType<typeof createIntegrationApp>>
let tenants: Awaited<ReturnType<typeof seedTenants>>
const email = "ada@example.test"
const send = `mutation($email: String!) {
	sendLoginCodeEmailForUser(email: $email) { id }
}`
const login = `mutation($email: String!, $code: String!, $app: Int!, $key: String!) {
	createSessionWithLoginCode(email: $email, code: $code, appId: $app, apiKey: $key) {
		accessToken websiteAccessToken
	}
}`

beforeAll(async () => {
	harness = await createIntegrationApp()
})
beforeEach(async () => {
	await harness.reset()
	tenants = await seedTenants(harness.prisma)
	vi.mocked(harness.dependencies.resend.emails.send).mockResolvedValue({
		data: { id: "email" },
		error: null
	} as never)
})
afterEach(async () => {
	vi.mocked(harness.dependencies.resend.emails.send).mockReset()
	await harness.reset()
})
afterAll(async () => {
	await harness?.close()
})

function passwordlessUser() {
	return tenants.make.user({ email, password: null })
}

async function sendCode(address = email, dev = tenants.admin) {
	return await harness.execute(send, { email: address }, developerToken(dev))
}

/** The code of the last sent email */
function sentCode(): string {
	const calls = vi.mocked(harness.dependencies.resend.emails.send).mock.calls
	const payload = calls[calls.length - 1][0] as {
		to: string
		subject: string
		react: { props: { code: string } }
	}
	expect(payload.subject).toContain(payload.react.props.code)
	return payload.react.props.code
}

async function loginWithCode(code: string, address = email) {
	return await harness.execute(
		login,
		{
			email: address,
			code,
			app: Number(tenants.app.id),
			key: tenants.dev.apiKey
		},
		developerToken(tenants.admin)
	)
}

function errorCode(response: {
	errors?: readonly { extensions?: { code?: unknown } }[]
}) {
	return response.errors?.[0].extensions?.code
}

it("sends a code to a user without password and logs in with it once", async () => {
	const user = await passwordlessUser()
	expect((await sendCode(email.toUpperCase())).errors).toBeUndefined()

	const payload = vi.mocked(harness.dependencies.resend.emails.send).mock
		.calls[0][0] as { to: string }
	expect(payload.to).toBe(email)
	const code = sentCode()
	expect(code).toMatch(/^\d{6}$/)

	// Only the hash is stored
	const stored = await harness.prisma.user.findUnique({
		where: { id: user.id }
	})
	expect(stored.loginCode).not.toBe(code)
	expect(stored.loginCodeExpiresAt.getTime()).toBeGreaterThan(Date.now())

	const response = await loginWithCode(code)
	expect(response.errors).toBeUndefined()
	const result = response.data.createSessionWithLoginCode as {
		accessToken: string
		websiteAccessToken: string
	}
	const sessions = await harness.prisma.session.findMany({
		where: { userId: user.id }
	})
	expect(sessions.map(s => s.token).sort()).toEqual(
		[result.accessToken, result.websiteAccessToken].sort()
	)
	expect(
		await harness.prisma.user.findUnique({ where: { id: user.id } })
	).toMatchObject({ loginCode: null, loginCodeExpiresAt: null })

	// The code works only once
	expect(errorCode(await loginWithCode(code))).toBe("LOGIN_CODE_EXPIRED")
})

it("sends a code to a user with password, who can also log in with it", async () => {
	const response = await harness.execute(
		`mutation($email: String!) {
			sendLoginCodeEmailForUser(email: $email) { hasPassword }
		}`,
		{ email: tenants.owner.email },
		developerToken(tenants.admin)
	)
	expect(response.errors).toBeUndefined()
	expect(response.data.sendLoginCodeEmailForUser).toEqual({
		hasPassword: true
	})

	const result = await loginWithCode(sentCode(), tenants.owner.email)
	expect(result.errors).toBeUndefined()
})

it("tells that a user without password has none", async () => {
	await passwordlessUser()
	const response = await harness.execute(
		`mutation($email: String!) {
			sendLoginCodeEmailForUser(email: $email) { hasPassword }
		}`,
		{ email },
		developerToken(tenants.admin)
	)
	expect(response.data.sendLoginCodeEmailForUser).toEqual({
		hasPassword: false
	})
})

it("sends no code to an unknown email", async () => {
	const response = await sendCode("nobody@example.test")
	expect(errorCode(response)).toBe("USER_DOES_NOT_EXIST")
	expect(harness.dependencies.resend.emails.send).not.toHaveBeenCalled()
})

it("only sends a code to the first developer", async () => {
	await passwordlessUser()
	expect(errorCode(await sendCode(email, tenants.dev))).toBe(
		"ACTION_NOT_ALLOWED"
	)
	expect(harness.dependencies.resend.emails.send).not.toHaveBeenCalled()
})

it("sends a new code only after a minute and the new code replaces the old one", async () => {
	const user = await passwordlessUser()
	await sendCode()
	const oldCode = sentCode()

	expect(errorCode(await sendCode())).toBe("LOGIN_CODE_RECENTLY_SENT")
	expect(harness.dependencies.resend.emails.send).toHaveBeenCalledTimes(1)

	// The code was sent 61 seconds ago
	await harness.prisma.user.update({
		where: { id: user.id },
		data: { loginCodeExpiresAt: new Date(Date.now() + 539_000) }
	})
	expect((await sendCode()).errors).toBeUndefined()
	const newCode = sentCode()

	if (oldCode != newCode) {
		expect(errorCode(await loginWithCode(oldCode))).toBe(
			"LOGIN_CODE_INCORRECT"
		)
	}
	expect((await loginWithCode(newCode)).errors).toBeUndefined()
})

it("voids the code after five attempts", async () => {
	await passwordlessUser()
	await sendCode()
	const code = sentCode()
	const wrong = code == "000000" ? "111111" : "000000"

	for (let i = 0; i < 5; i++) {
		expect(errorCode(await loginWithCode(wrong))).toBe("LOGIN_CODE_INCORRECT")
	}
	expect(errorCode(await loginWithCode(code))).toBe("LOGIN_CODE_EXPIRED")
	expect(
		await harness.prisma.session.count({ where: { user: { email } } })
	).toBe(0)
})

it("rejects an expired code", async () => {
	const user = await passwordlessUser()
	await sendCode()
	await harness.prisma.user.update({
		where: { id: user.id },
		data: { loginCodeExpiresAt: new Date(Date.now() - 1000) }
	})
	expect(errorCode(await loginWithCode(sentCode()))).toBe("LOGIN_CODE_EXPIRED")
})

it("rejects a login without a sent code and for an unknown user", async () => {
	await passwordlessUser()
	expect(errorCode(await loginWithCode("123456"))).toBe("LOGIN_CODE_EXPIRED")
	expect(errorCode(await loginWithCode("123456", "nobody@example.test"))).toBe(
		"USER_DOES_NOT_EXIST"
	)
})

it("creates only one session for parallel logins with the same code", async () => {
	const user = await passwordlessUser()
	await sendCode()
	const code = sentCode()

	const results = await Promise.all([
		loginWithCode(code),
		loginWithCode(code),
		loginWithCode(code)
	])
	expect(results.filter(r => r.errors == null)).toHaveLength(1)
	expect(
		await harness.prisma.session.count({ where: { userId: user.id } })
	).toBe(2)
})
