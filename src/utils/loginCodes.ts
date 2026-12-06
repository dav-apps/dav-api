import bcrypt from "bcrypt"
import { randomInt } from "node:crypto"
import { DateTime } from "luxon"
import type { PrismaClient, User } from "../prisma.js"

const loginCodeValidity = { minutes: 10 }
const loginCodeResendInterval = { minutes: 1 }
export const maxLoginCodeAttempts = 5

/** Whether the last login code of the user was sent less than a minute ago */
export function wasLoginCodeRecentlySent(user: User): boolean {
	if (user.loginCodeExpiresAt == null) return false

	const sentAt = DateTime.fromJSDate(user.loginCodeExpiresAt).minus(
		loginCodeValidity
	)
	return sentAt.plus(loginCodeResendInterval) > DateTime.now()
}

/** Generates a new six digit login code, stores its hash and returns the code */
export async function createLoginCode(
	prisma: PrismaClient,
	userId: bigint
): Promise<string> {
	const code = randomInt(0, 1_000_000).toString().padStart(6, "0")

	await prisma.user.update({
		where: { id: userId },
		data: {
			loginCode: await bcrypt.hash(code, 10),
			loginCodeExpiresAt: DateTime.now().plus(loginCodeValidity).toJSDate(),
			loginCodeAttempts: 0
		}
	})

	return code
}

/**
 * Checks the login code of the user and removes it if it is correct.
 * Every check counts as an attempt, so the code can't be guessed.
 */
export async function useLoginCode(
	prisma: PrismaClient,
	user: User,
	code: string
): Promise<"valid" | "incorrect" | "expired"> {
	if (user.loginCode == null) return "expired"

	// Count the attempt first, so that parallel requests can't try more codes
	const counted = await prisma.user.updateMany({
		where: {
			id: user.id,
			loginCode: user.loginCode,
			loginCodeAttempts: { lt: maxLoginCodeAttempts },
			loginCodeExpiresAt: { gt: new Date() }
		},
		data: { loginCodeAttempts: { increment: 1 } }
	})

	if (counted.count == 0) return "expired"

	if (!/^\d{6}$/.test(code) || !(await bcrypt.compare(code, user.loginCode))) {
		return "incorrect"
	}

	// Remove the code, a parallel request with the same code gets nothing
	const used = await prisma.user.updateMany({
		where: { id: user.id, loginCode: user.loginCode },
		data: { loginCode: null, loginCodeExpiresAt: null, loginCodeAttempts: 0 }
	})

	return used.count == 1 ? "valid" : "expired"
}
