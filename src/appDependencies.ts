import type { PrismaClient } from "./prisma.js"
import type { RedisClient } from "./redis.js"
import type Stripe from "stripe"
import type { Resend } from "resend"
import type { AxiosInstance } from "axios"
import type webPush from "web-push"
import type { FileService } from "./utils/files.js"
import type { IdTokenVerifier } from "./utils/idTokens.js"

export interface AppDependencies {
	prisma: PrismaClient
	redis: RedisClient
	stripe: Stripe
	resend: Resend
	files: FileService
	webhookHttp: Pick<AxiosInstance, "request">
	/** Downloads the profile images of identity providers */
	profileImageHttp: Pick<AxiosInstance, "request">
	stripeWebhookSecret?: string
	/** Missing if the login with Google is not configured */
	googleIdTokenVerifier?: IdTokenVerifier
	/** Missing if the login with Apple is not configured */
	appleIdTokenVerifier?: IdTokenVerifier
}

export interface TaskDependencies {
	prisma: PrismaClient
	redis: RedisClient
	webPush: Pick<typeof webPush, "sendNotification">
}
