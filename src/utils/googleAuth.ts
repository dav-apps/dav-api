import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose"

const googleIssuers = ["https://accounts.google.com", "accounts.google.com"]
const googleCertsUrl = new URL("https://www.googleapis.com/oauth2/v3/certs")

export interface GoogleIdentity {
	/** The stable id of the Google account */
	sub: string
	email: string | null
	emailVerified: boolean
	firstName: string | null
}

export interface GoogleIdTokenVerifier {
	/** Resolves with the identity of a valid id token, rejects otherwise */
	verify(idToken: string): Promise<GoogleIdentity>
}

/**
 * Verifies Google id tokens for the given OAuth client ids,
 * as described in https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
 */
export function createGoogleIdTokenVerifier(
	clientIds: string[],
	keys: JWTVerifyGetKey = createRemoteJWKSet(googleCertsUrl)
): GoogleIdTokenVerifier {
	if (clientIds.length == 0) {
		throw new Error("At least one Google client id is required")
	}

	return {
		async verify(idToken: string) {
			const { payload } = await jwtVerify(idToken, keys, {
				issuer: googleIssuers,
				audience: clientIds,
				requiredClaims: ["sub", "exp", "iat"]
			})

			const firstName =
				typeof payload.given_name == "string"
					? payload.given_name
					: typeof payload.name == "string"
						? payload.name
						: null

			return {
				sub: payload.sub,
				email: typeof payload.email == "string" ? payload.email : null,
				emailVerified:
					payload.email_verified === true ||
					payload.email_verified === "true",
				firstName
			}
		}
	}
}

/** Reads the comma separated GOOGLE_CLIENT_IDS, returns null if it is not set */
export function createGoogleIdTokenVerifierFromEnv(
	value: string | undefined
): GoogleIdTokenVerifier | null {
	const clientIds = (value ?? "")
		.split(",")
		.map(id => id.trim())
		.filter(id => id.length > 0)

	if (clientIds.length == 0) return null
	return createGoogleIdTokenVerifier(clientIds)
}
