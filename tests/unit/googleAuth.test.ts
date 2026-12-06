import { beforeAll, describe, expect, it } from "vitest"
import {
	SignJWT,
	createLocalJWKSet,
	exportJWK,
	generateKeyPair,
	type CryptoKey,
	type JWTPayload
} from "jose"
import {
	createGoogleIdTokenVerifier,
	createGoogleIdTokenVerifierFromEnv
} from "../../src/utils/googleAuth.js"

const clientId = "client-id.apps.googleusercontent.com"
let googleKey: CryptoKey
let otherKey: CryptoKey
let verifier: ReturnType<typeof createGoogleIdTokenVerifier>

beforeAll(async () => {
	const google = await generateKeyPair("RS256")
	const other = await generateKeyPair("RS256")
	googleKey = google.privateKey
	otherKey = other.privateKey
	const jwk = {
		...(await exportJWK(google.publicKey)),
		kid: "google",
		alg: "RS256"
	}
	verifier = createGoogleIdTokenVerifier(
		[clientId],
		createLocalJWKSet({ keys: [jwk] })
	)
})

function sign(
	claims: JWTPayload,
	options: { key?: CryptoKey; expiresIn?: string | number } = {}
) {
	return new SignJWT({
		iss: "https://accounts.google.com",
		aud: clientId,
		sub: "google-user-1",
		email: "user@example.com",
		email_verified: true,
		given_name: "Ada",
		...claims
	})
		.setProtectedHeader({ alg: "RS256", kid: "google" })
		.setIssuedAt()
		.setExpirationTime(options.expiresIn ?? "1h")
		.sign(options.key ?? googleKey)
}

describe("Google id tokens", () => {
	it("returns the identity of a valid token", async () => {
		await expect(verifier.verify(await sign({}))).resolves.toEqual({
			sub: "google-user-1",
			email: "user@example.com",
			emailVerified: true,
			firstName: "Ada"
		})
	})

	it("accepts the issuer without scheme and falls back to the full name", async () => {
		const token = await sign({
			iss: "accounts.google.com",
			given_name: undefined,
			name: "Ada Lovelace",
			email_verified: "false"
		})
		await expect(verifier.verify(token)).resolves.toMatchObject({
			emailVerified: false,
			firstName: "Ada Lovelace"
		})
	})

	it.each([
		["another audience", { aud: "other-client" }, {}],
		["another issuer", { iss: "https://evil.example.com" }, {}],
		["no subject", { sub: undefined }, {}],
		[
			"an expired token",
			{},
			{ expiresIn: Math.floor(Date.now() / 1000) - 60 }
		],
		["another signing key", {}, { key: "other" }]
	])("rejects %s", async (_name, claims, options: any) => {
		const token = await sign(claims, {
			...options,
			key: options.key == "other" ? otherKey : undefined
		})
		await expect(verifier.verify(token)).rejects.toThrow()
	})

	it("rejects malformed tokens", async () => {
		await expect(verifier.verify("not-a-token")).rejects.toThrow()
	})

	it("is only configured with client ids", () => {
		expect(createGoogleIdTokenVerifierFromEnv(undefined)).toBeNull()
		expect(createGoogleIdTokenVerifierFromEnv(" , ")).toBeNull()
		expect(createGoogleIdTokenVerifierFromEnv("a, b")).not.toBeNull()
		expect(() => createGoogleIdTokenVerifier([])).toThrow()
	})
})
