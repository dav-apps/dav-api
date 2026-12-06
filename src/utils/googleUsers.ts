import { apiErrors } from "../errors.js"
import { IdentityProvider, Prisma, type PrismaClient } from "../prisma.js"
import { throwApiError } from "../utils.js"
import type { GoogleIdentity } from "./googleAuth.js"
import { validateFirstNameLength } from "./validation.js"

/**
 * Returns the id of the user linked to the Google account.
 * Links an existing user with the same email or creates a new user,
 * if the Google account is not linked yet.
 */
export async function findOrCreateGoogleUser(
	prisma: PrismaClient,
	identity: GoogleIdentity
): Promise<bigint> {
	// Two first logins with the same Google account at the same time
	// conflict on the unique identity; the retry finds the linked user
	for (let attempt = 1; ; attempt++) {
		try {
			return await linkOrCreateGoogleUser(prisma, identity)
		} catch (error) {
			if (
				attempt < 2 &&
				error instanceof Prisma.PrismaClientKnownRequestError &&
				error.code == "P2002"
			) {
				continue
			}

			throw error
		}
	}
}

async function linkOrCreateGoogleUser(
	prisma: PrismaClient,
	identity: GoogleIdentity
): Promise<bigint> {
	return await prisma.$transaction(async tx => {
		const linkedIdentity = await tx.userIdentity.findUnique({
			where: {
				provider_providerUserId: {
					provider: IdentityProvider.google,
					providerUserId: identity.sub
				}
			}
		})

		if (linkedIdentity != null) {
			if (identity.email != null && identity.email != linkedIdentity.email) {
				await tx.userIdentity.update({
					where: { id: linkedIdentity.id },
					data: { email: identity.email }
				})
			}

			return linkedIdentity.userId
		}

		// Only an email verified by Google may link or create an account
		if (identity.email == null || !identity.emailVerified) {
			throwApiError(apiErrors.googleEmailNotVerified)
		}

		let user = await tx.user.findFirst({
			where: { email: { equals: identity.email, mode: "insensitive" } }
		})

		if (user == null) {
			user = await tx.user.create({
				data: {
					email: identity.email,
					firstName: getFirstNameForGoogleUser(identity),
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
				provider: IdentityProvider.google,
				providerUserId: identity.sub,
				email: identity.email
			}
		})

		return user.id
	})
}

function getFirstNameForGoogleUser(identity: GoogleIdentity): string {
	for (let name of [identity.firstName, identity.email?.split("@")[0]]) {
		name = name?.trim().substring(0, 20).trim()

		if (name != null && validateFirstNameLength(name) == null) {
			return name
		}
	}

	return "User"
}
