import type { ResolverContext } from "../types.js"
import type { IdentityProvider, UserIdentity } from "../prisma.js"
import { apiErrors } from "../errors.js"
import { throwApiError, getSessionFromToken } from "../utils.js"
import { linkUserIdentity, verifyIdToken } from "../utils/userIdentities.js"

export async function createUserIdentity(
	parent: any,
	args: {
		provider: IdentityProvider
		idToken: string
		nonce?: string
	},
	context: ResolverContext
): Promise<UserIdentity> {
	const accessToken = context.authorization

	if (accessToken == null) {
		throwApiError(apiErrors.notAuthenticated)
	}

	// Get the session
	const session = await getSessionFromToken({
		token: accessToken,
		prisma: context.prisma
	})

	// Make sure this was called from the website
	if (session.appId != BigInt(process.env.DAV_APPS_APP_ID)) {
		throwApiError(apiErrors.actionNotAllowed)
	}

	const identity = await verifyIdToken(
		context,
		args.provider,
		args.idToken,
		args.nonce
	)

	return await linkUserIdentity(
		context.prisma,
		session.userId,
		args.provider,
		identity
	)
}

export function id(userIdentity: UserIdentity): number {
	return Number(userIdentity.id)
}
