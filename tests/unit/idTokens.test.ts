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
	createAppleIdTokenVerifier,
	createGoogleIdTokenVerifier,
	parseClientIds,
	type IdTokenVerifier
} from "../../src/utils/idTokens.js"

const clientId = "client-id"
let providerKey: CryptoKey
let otherKey: CryptoKey
let google: IdTokenVerifier
let apple: IdTokenVerifier

beforeAll(async () => {
	const provider = await generateKeyPair("RS256")
	const other = await generateKeyPair("RS256")
	providerKey = provider.privateKey
	otherKey = other.privateKey
	const keys = createLocalJWKSet({
		keys: [
			{
				...(await exportJWK(provider.publicKey)),
				kid: "provider",
				alg: "RS256"
			}
		]
	})
	google = createGoogleIdTokenVerifier([clientId], keys)
	apple = createAppleIdTokenVerifier([clientId], keys)
})

function sign(
	claims: JWTPayload,
	options: { key?: CryptoKey; expiresIn?: string | number } = {}
) {
	return new SignJWT({
		iss: "https://accounts.google.com",
		aud: clientId,
		sub: "user-1",
		email: "user@example.com",
		email_verified: true,
		given_name: "Ada",
		...claims
	})
		.setProtectedHeader({ alg: "RS256", kid: "provider" })
		.setIssuedAt()
		.setExpirationTime(options.expiresIn ?? "1h")
		.sign(options.key ?? providerKey)
}

describe("Google id tokens", () => {
	it("returns the identity of a valid token", async () => {
		const picture = "https://lh3.googleusercontent.com/a/picture=s96-c"
		await expect(google.verify(await sign({ picture }))).resolves.toEqual({
			sub: "user-1",
			email: "user@example.com",
			emailVerified: true,
			firstName: "Ada",
			pictureUrl: picture
		})
	})

	it("accepts the issuer without scheme and falls back to the full name", async () => {
		const token = await sign({
			iss: "accounts.google.com",
			given_name: undefined,
			name: "Ada Lovelace",
			email_verified: "false"
		})
		await expect(google.verify(token)).resolves.toMatchObject({
			emailVerified: false,
			firstName: "Ada Lovelace"
		})
	})

	it.each([
		["another audience", { aud: "other-client" }, {}],
		["another issuer", { iss: "https://appleid.apple.com" }, {}],
		["no subject", { sub: undefined }, {}],
		[
			"an expired token",
			{},
			{ expiresIn: Math.floor(Date.now() / 1000) - 60 }
		],
		["another signing key", {}, { key: "other" }]
	])(
		"rejects %s",
		async (_name, claims, options: { key?: string; expiresIn?: number }) => {
			const token = await sign(claims, {
				...options,
				key: options.key == "other" ? otherKey : undefined
			})
			await expect(google.verify(token)).rejects.toThrow()
		}
	)

	it("rejects malformed tokens", async () => {
		await expect(google.verify("not-a-token")).rejects.toThrow()
	})
})

describe("Apple id tokens", () => {
	const appleClaims = {
		iss: "https://appleid.apple.com",
		email: "abc123@privaterelay.appleid.com",
		email_verified: "true",
		is_private_email: "true",
		given_name: undefined as string | undefined
	}

	it("returns the identity without a name", async () => {
		await expect(apple.verify(await sign(appleClaims))).resolves.toEqual({
			sub: "user-1",
			email: "abc123@privaterelay.appleid.com",
			emailVerified: true,
			firstName: null,
			pictureUrl: null
		})
	})

	it("rejects tokens of Google", async () => {
		await expect(apple.verify(await sign({}))).rejects.toThrow()
	})

	it("checks the nonce", async () => {
		const token = await sign({ ...appleClaims, nonce: "nonce-1" })
		await expect(apple.verify(token, "nonce-1")).resolves.toBeDefined()
		await expect(apple.verify(token, "nonce-2")).rejects.toThrow()
		await expect(
			apple.verify(await sign(appleClaims), "nonce-1")
		).rejects.toThrow()
	})
})

describe("client ids", () => {
	it("are parsed from a comma separated list", () => {
		expect(parseClientIds(undefined)).toEqual([])
		expect(parseClientIds(" , ")).toEqual([])
		expect(parseClientIds("a, b")).toEqual(["a", "b"])
	})

	it("are required", () => {
		expect(() => createGoogleIdTokenVerifier([])).toThrow()
		expect(() => createAppleIdTokenVerifier([])).toThrow()
	})
})
