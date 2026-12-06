import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose"

const googleIssuers = ["https://accounts.google.com", "accounts.google.com"]
const googleKeysUrl = new URL("https://www.googleapis.com/oauth2/v3/certs")
const appleIssuers = ["https://appleid.apple.com"]
const appleKeysUrl = new URL("https://appleid.apple.com/auth/keys")

export interface IdTokenIdentity {
	/** The stable id of the account at the identity provider */
	sub: string
	email: string | null
	emailVerified: boolean
	firstName: string | null
	/** Only Google sends a profile picture */
	pictureUrl: string | null
}

export interface IdTokenVerifier {
	/**
	 * Resolves with the identity of a valid id token, rejects otherwise.
	 * If a nonce is given, the token must contain the same nonce.
	 */
	verify(idToken: string, nonce?: string): Promise<IdTokenIdentity>
}

/**
 * Verifies Google id tokens for the given OAuth client ids,
 * see https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
 */
export function createGoogleIdTokenVerifier(
	clientIds: string[],
	keys: JWTVerifyGetKey = createRemoteJWKSet(googleKeysUrl)
): IdTokenVerifier {
	return createIdTokenVerifier(googleIssuers, clientIds, keys)
}

/**
 * Verifies Apple id tokens for the given Services IDs and Bundle IDs,
 * see https://developer.apple.com/documentation/signinwithapple/verifying-a-user
 */
export function createAppleIdTokenVerifier(
	clientIds: string[],
	keys: JWTVerifyGetKey = createRemoteJWKSet(appleKeysUrl)
): IdTokenVerifier {
	return createIdTokenVerifier(appleIssuers, clientIds, keys)
}

/** Splits a comma separated list of client ids, such as GOOGLE_CLIENT_IDS */
export function parseClientIds(value: string | undefined): string[] {
	return (value ?? "")
		.split(",")
		.map(id => id.trim())
		.filter(id => id.length > 0)
}

function createIdTokenVerifier(
	issuers: string[],
	clientIds: string[],
	keys: JWTVerifyGetKey
): IdTokenVerifier {
	if (clientIds.length == 0) {
		throw new Error("At least one client id is required")
	}

	return {
		async verify(idToken: string, nonce?: string) {
			const { payload } = await jwtVerify(idToken, keys, {
				issuer: issuers,
				audience: clientIds,
				requiredClaims: ["sub", "exp", "iat"]
			})

			if (nonce != null && payload.nonce !== nonce) {
				throw new Error("The nonce of the id token does not match")
			}

			// Apple has no name in the id token
			const firstName =
				typeof payload.given_name == "string"
					? payload.given_name
					: typeof payload.name == "string"
						? payload.name
						: null

			return {
				sub: payload.sub,
				email: typeof payload.email == "string" ? payload.email : null,
				// Apple sends booleans as strings
				emailVerified:
					payload.email_verified === true ||
					payload.email_verified === "true",
				firstName,
				pictureUrl:
					typeof payload.picture == "string" ? payload.picture : null
			}
		}
	}
}
