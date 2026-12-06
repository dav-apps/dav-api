import { Express, Request, Response, raw } from "express"
import cors from "cors"
import imageType from "image-type"
import {
	getSessionFromToken,
	throwEndpointError,
	handleEndpointError
} from "../utils.js"
import { apiErrors } from "../errors.js"
import type { AppDependencies } from "../appDependencies.js"
import { validateImageContentType } from "../utils/validation.js"
import { storeUserProfileImage } from "../utils/profileImages.js"

export async function uploadUserProfileImage(
	req: Request,
	res: Response,
	dependencies: AppDependencies
) {
	const { prisma } = dependencies
	try {
		const accessToken = req.headers.authorization
		const session = await getSessionFromToken({
			prisma,
			token: accessToken,
			context: "endpoint"
		})

		// Make sure this was called from the website
		if (session.appId != BigInt(process.env.DAV_APPS_APP_ID)) {
			throwEndpointError(apiErrors.actionNotAllowed)
		}

		// Check if content type is supported
		const contentType = req.headers["content-type"]
		throwEndpointError(validateImageContentType(contentType))

		// Validate the image
		const imageTypeResult = await imageType(req.body)

		if (imageTypeResult == null || imageTypeResult.mime != contentType) {
			throwEndpointError(apiErrors.imageDataInvalid)
		}

		// Upload the file and update the profile image
		const stored = await storeUserProfileImage(dependencies, session.userId, {
			data: req.body,
			mime: imageTypeResult.mime,
			ext: imageTypeResult.ext
		})

		if (!stored) {
			throwEndpointError(apiErrors.unexpectedError)
		}

		res.status(200).json({})
	} catch (error) {
		handleEndpointError(res, error)
	}
}

export function setup(app: Express, dependencies: AppDependencies) {
	app.put(
		"/user/profileImage",
		raw({ type: "*/*", limit: "10mb" }),
		cors(),
		(req, res) => uploadUserProfileImage(req, res, dependencies)
	)
}
