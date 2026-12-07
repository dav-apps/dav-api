import { apiErrors } from "../errors.js"
import type { AppDependencies } from "../appDependencies.js"
import {
	IdentityProvider,
	Prisma,
	type PrismaClient,
	type UserIdentity
} from "../prisma.js"
import { throwApiError } from "../utils.js"
import type { IdTokenIdentity } from "./idTokens.js"
import { validateFirstNameLength } from "./validation.js"

/** Verifies the id token with the verifier of the provider, throws an api error otherwise */
export async function verifyIdToken(
	dependencies: AppDependencies,
	provider: IdentityProvider,
	idToken: string,
	nonce?: string
): Promise<IdTokenIdentity> {
	const verifier =
		provider == IdentityProvider.GOOGLE
			? dependencies.googleIdTokenVerifier
			: dependencies.appleIdTokenVerifier

	if (verifier == null) {
		throwApiError(apiErrors.identityProviderNotAvailable)
	}

	try {
		return await verifier.verify(idToken, nonce ?? undefined)
	} catch {
		throwApiError(apiErrors.idTokenInvalid)
	}
}

/**
 * Returns the id of the user linked to the account at the provider.
 * Links an existing user with the same email or creates a new user,
 * if the account is not linked yet.
 */
export async function findOrCreateUserForIdentity(
	prisma: PrismaClient,
	provider: IdentityProvider,
	identity: IdTokenIdentity
): Promise<{ userId: bigint; created: boolean }> {
	// Two first logins with the same account at the same time
	// conflict on the unique identity; the retry finds the linked user
	for (let attempt = 1; ; attempt++) {
		try {
			return await linkOrCreateUser(prisma, provider, identity)
		} catch (error) {
			if (attempt < 2 && isUniqueConstraintError(error)) continue
			throw error
		}
	}
}

/** Links the account at the provider to the user, if it is not linked to another user */
export async function linkUserIdentity(
	prisma: PrismaClient,
	userId: bigint,
	provider: IdentityProvider,
	identity: IdTokenIdentity
): Promise<UserIdentity> {
	const where = {
		provider_providerUserId: { provider, providerUserId: identity.sub }
	}
	const linkedIdentity = await prisma.userIdentity.findUnique({ where })

	if (linkedIdentity != null) {
		if (linkedIdentity.userId != userId) {
			throwApiError(apiErrors.userIdentityAlreadyLinked)
		}

		return linkedIdentity
	}

	try {
		return await prisma.userIdentity.create({
			data: {
				userId,
				provider,
				providerUserId: identity.sub,
				email: identity.email
			}
		})
	} catch (error) {
		if (!isUniqueConstraintError(error)) throw error

		// Linked by a request at the same time
		const identityOfRace = await prisma.userIdentity.findUnique({ where })

		if (identityOfRace?.userId != userId) {
			throwApiError(apiErrors.userIdentityAlreadyLinked)
		}

		return identityOfRace
	}
}

async function linkOrCreateUser(
	prisma: PrismaClient,
	provider: IdentityProvider,
	identity: IdTokenIdentity
): Promise<{ userId: bigint; created: boolean }> {
	return await prisma.$transaction(async tx => {
		const linkedIdentity = await tx.userIdentity.findUnique({
			where: {
				provider_providerUserId: { provider, providerUserId: identity.sub }
			}
		})

		if (linkedIdentity != null) {
			if (identity.email != null && identity.email != linkedIdentity.email) {
				await tx.userIdentity.update({
					where: { id: linkedIdentity.id },
					data: { email: identity.email }
				})
			}

			return { userId: linkedIdentity.userId, created: false }
		}

		// Only an email verified by the provider may link or create an account
		if (identity.email == null || !identity.emailVerified) {
			throwApiError(apiErrors.identityEmailNotVerified)
		}

		let user = await tx.user.findFirst({
			where: { email: { equals: identity.email, mode: "insensitive" } }
		})
		const created = user == null

		if (user == null) {
			user = await tx.user.create({
				data: {
					email: identity.email,
					firstName: getFirstNameForIdentity(identity),
					confirmed: true
				}
			})
		} else if (!user.confirmed) {
			// Someone else may have signed up with this email before and still
			// knows the password, so the owner of the email takes the account over
			await tx.session.deleteMany({ where: { userId: user.id } })

			user = await tx.user.update({
				where: { id: user.id },
				data: {
					confirmed: true,
					password: null,
					emailConfirmationToken: null,
					passwordConfirmationToken: null,
					newEmail: null,
					newPassword: null
				}
			})
		}

		await tx.userIdentity.create({
			data: {
				userId: user.id,
				provider,
				providerUserId: identity.sub,
				email: identity.email
			}
		})

		return { userId: user.id, created }
	})
}

function getFirstNameForIdentity(identity: IdTokenIdentity): string {
	for (let name of [identity.firstName, identity.email?.split("@")[0]]) {
		name = name?.trim().substring(0, 20).trim()

		if (name != null && validateFirstNameLength(name) == null) {
			return name
		}
	}

	return "User"
}

function isUniqueConstraintError(error: unknown) {
	return (
		error instanceof Prisma.PrismaClientKnownRequestError &&
		error.code == "P2002"
	)
}

/**
 * Returns how the user logs in, for the user snapshots: the provider of
 * the identity linked first, or null if the user logs in only with the email.
 * Expects the identities ordered by createdAt.
 */
export function loginMethod(
	userIdentities: Pick<UserIdentity, "provider">[]
): IdentityProvider | null {
	return userIdentities[0]?.provider ?? null
}
