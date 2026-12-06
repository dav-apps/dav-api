import imageType from "image-type"
import type { AppDependencies } from "../appDependencies.js"
import { validateImageContentType } from "./validation.js"

const maxProfileImageSize = 5 * 1024 * 1024

/**
 * Uploads the image as the profile image of the user and stores its metadata.
 * Returns false if the file storage did not return an etag.
 */
export async function storeUserProfileImage(
	dependencies: Pick<AppDependencies, "prisma" | "files">,
	userId: bigint,
	image: { data: Buffer; mime: string; ext: string }
): Promise<boolean> {
	const { prisma, files } = dependencies

	const userProfileImage = await prisma.userProfileImage.findFirst({
		where: { userId }
	})

	const etag = await files.upload(
		`profileImages/${userId}`,
		image.data,
		image.mime
	)

	if (etag == null) return false

	if (userProfileImage == null) {
		await prisma.userProfileImage.create({
			data: { userId, ext: image.ext, mimeType: image.mime, etag }
		})
	} else {
		await prisma.userProfileImage.update({
			where: { id: userProfileImage.id },
			data: { etag, ext: image.ext, mimeType: image.mime }
		})
	}

	return true
}

/**
 * Downloads the profile picture of a Google account and stores it as the profile image of the user.
 * Returns false instead of throwing, as the user can still upload an image later.
 */
export async function importGoogleProfileImage(
	dependencies: Pick<AppDependencies, "prisma" | "files" | "profileImageHttp">,
	userId: bigint,
	pictureUrl: string
): Promise<boolean> {
	try {
		const url = new URL(pictureUrl)

		// The url comes from the signed id token, only load it from Google anyway
		if (
			url.protocol != "https:" ||
			!url.hostname.endsWith(".googleusercontent.com")
		) {
			return false
		}

		// Google sends a picture of 96 pixels, ask for a larger one
		url.pathname = url.pathname.replace(/=s\d+-c$/, "=s400-c")

		const response = await dependencies.profileImageHttp.request<ArrayBuffer>(
			{
				url: url.href,
				method: "GET",
				responseType: "arraybuffer",
				timeout: 5000,
				maxRedirects: 0,
				maxContentLength: maxProfileImageSize
			}
		)

		const data = Buffer.from(response.data)
		const type = await imageType(data)

		if (type == null || validateImageContentType(type.mime) != null) {
			return false
		}

		return await storeUserProfileImage(dependencies, userId, {
			data,
			mime: type.mime,
			ext: type.ext
		})
	} catch (error) {
		console.error("Importing the Google profile image failed", error)
		return false
	}
}
