import nodeCron from "node-cron"
import { DateTime } from "luxon"
import type { TaskDependencies } from "./appDependencies.js"
import { userWasActive, saveTableObjectInRedis } from "./utils.js"
import { loginMethod } from "./utils/userIdentities.js"
import { IdentityProvider } from "./prisma.js"

const timezone = "Etc/UTC"

export function setupTasks(dependencies: TaskDependencies) {
	const tasks = createTasks(dependencies)
	const scheduledTasks = [
		nodeCron.schedule("0 1 * * *", tasks.updateRedisCaches, { timezone }),
		nodeCron.schedule("0 0 0 * * *", tasks.createUserSnapshots, { timezone }),
		nodeCron.schedule("0 0 0 * * *", tasks.createAppUserSnapshots, {
			timezone
		}),
		nodeCron.schedule("0 3 * * 0", tasks.deleteSessions, { timezone }),
		nodeCron.schedule("*/10 * * * *", tasks.sendNotifications, { timezone })
	]
	return () => scheduledTasks.forEach(task => task.stop())
}

// Jobs can be run directly without configuring VAPID or registering timers.
export function createTasks({ prisma, redis, webPush }: TaskDependencies) {
	async function updateRedisCaches() {
		const operations = await prisma.redisTableObjectOperation.findMany()

		for (let objOperation of operations) {
			if (objOperation.operation == "delete") {
				try {
					// Remove the table object and properties from redis
					await redis.del(`table_object:${objOperation.tableObjectUuid}`)

					let propertyKeys = await redis.keys(
						`table_object_property:*:*:${objOperation.tableObjectUuid}:*`
					)

					for (let key of propertyKeys) {
						await redis.del(key)
					}

					await prisma.redisTableObjectOperation.delete({
						where: { id: objOperation.id }
					})
				} catch (error) {}
			} else {
				let tableObject = await prisma.tableObject.findFirst({
					where: { uuid: objOperation.tableObjectUuid }
				})

				if (tableObject != null) {
					// Update the table object in redis
					await saveTableObjectInRedis(prisma, redis, tableObject)
				}

				await prisma.redisTableObjectOperation.delete({
					where: { id: objOperation.id }
				})
			}
		}
	}

	async function createUserSnapshots() {
		const users = await prisma.user.findMany({
			include: {
				userIdentities: {
					select: { provider: true },
					orderBy: { createdAt: "asc" }
				}
			}
		})

		let dailyActive = 0
		let weeklyActive = 0
		let monthlyActive = 0
		let yearlyActive = 0
		let freePlan = 0
		let plusPlan = 0
		let proPlan = 0
		let emailConfirmed = 0
		let emailUnconfirmed = 0
		let emailLogin = 0
		let googleLogin = 0
		let appleLogin = 0

		for (let user of users) {
			if (userWasActive(user.lastActive, "day")) {
				dailyActive++
			}

			if (userWasActive(user.lastActive, "week")) {
				weeklyActive++
			}

			if (userWasActive(user.lastActive, "month")) {
				monthlyActive++
			}

			if (userWasActive(user.lastActive, "year")) {
				yearlyActive++
			}

			switch (user.plan) {
				case 1:
					plusPlan++
					break
				case 2:
					proPlan++
					break
				default:
					freePlan++
					break
			}

			if (user.confirmed) {
				emailConfirmed++
			} else {
				emailUnconfirmed++
			}

			switch (loginMethod(user.userIdentities)) {
				case IdentityProvider.GOOGLE:
					googleLogin++
					break
				case IdentityProvider.APPLE:
					appleLogin++
					break
				default:
					emailLogin++
					break
			}
		}

		await prisma.userSnapshot.create({
			data: {
				time: DateTime.now().setZone("utc").startOf("day").toJSDate(),
				dailyActive,
				weeklyActive,
				monthlyActive,
				yearlyActive,
				freePlan,
				plusPlan,
				proPlan,
				emailConfirmed,
				emailUnconfirmed,
				emailLogin,
				googleLogin,
				appleLogin
			}
		})
	}

	async function createAppUserSnapshots() {
		const apps = await prisma.app.findMany()

		for (let app of apps) {
			const appUsers = await prisma.appUser.findMany({
				where: { appId: app.id },
				include: {
					user: {
						include: {
							userIdentities: {
								select: { provider: true },
								orderBy: { createdAt: "asc" }
							}
						}
					}
				}
			})

			let dailyActive = 0
			let weeklyActive = 0
			let monthlyActive = 0
			let yearlyActive = 0
			let freePlan = 0
			let plusPlan = 0
			let proPlan = 0
			let emailConfirmed = 0
			let emailUnconfirmed = 0
			let emailLogin = 0
			let googleLogin = 0
			let appleLogin = 0

			for (let appUser of appUsers) {
				if (userWasActive(appUser.lastActive, "day")) {
					dailyActive++
				}

				if (userWasActive(appUser.lastActive, "week")) {
					weeklyActive++
				}

				if (userWasActive(appUser.lastActive, "month")) {
					monthlyActive++
				}

				if (userWasActive(appUser.lastActive, "year")) {
					yearlyActive++
				}

				switch (appUser.user.plan) {
					case 1:
						plusPlan++
						break
					case 2:
						proPlan++
						break
					default:
						freePlan++
						break
				}

				if (appUser.user.confirmed) {
					emailConfirmed++
				} else {
					emailUnconfirmed++
				}

				switch (loginMethod(appUser.user.userIdentities)) {
					case IdentityProvider.GOOGLE:
						googleLogin++
						break
					case IdentityProvider.APPLE:
						appleLogin++
						break
					default:
						emailLogin++
						break
				}
			}

			await prisma.appUserSnapshot.create({
				data: {
					appId: app.id,
					time: DateTime.now().setZone("utc").startOf("day").toJSDate(),
					dailyActive,
					weeklyActive,
					monthlyActive,
					yearlyActive,
					freePlan,
					plusPlan,
					proPlan,
					emailConfirmed,
					emailUnconfirmed,
					emailLogin,
					googleLogin,
					appleLogin
				}
			})
		}
	}

	async function deleteSessions() {
		// Delete sessions which were not used in the last 4 months
		const minDate = DateTime.now().minus({ months: 4 }).toJSDate()

		const sessions = await prisma.session.findMany({
			where: { updatedAt: { lt: minDate } }
		})

		for (const session of sessions) {
			await prisma.session.delete({ where: { id: session.id } })
		}
	}

	async function sendNotifications() {
		const notifications = await prisma.notification.findMany({
			where: { time: { lte: new Date() } },
			include: {
				user: {
					include: {
						sessions: { include: { webPushSubscriptions: true } }
					}
				}
			}
		})

		for (let notification of notifications) {
			if (notification.title == null || notification.body == null) {
				await prisma.notification.delete({ where: { id: notification.id } })
				continue
			}

			// Send the notification to all web push subscriptions of the user
			let retryNeeded = false
			for (let session of notification.user.sessions) {
				if (session.appId != notification.appId) continue

				for (let webPushSubscription of session.webPushSubscriptions) {
					try {
						await webPush.sendNotification(
							{
								endpoint: webPushSubscription.endpoint,
								keys: {
									p256dh: webPushSubscription.p256dh,
									auth: webPushSubscription.auth
								}
							},
							JSON.stringify({
								title: notification.title,
								body: notification.body,
								icon: notification.icon,
								image: notification.image,
								href: notification.href
							})
						)
					} catch (error) {
						const statusCode =
							typeof error === "object" &&
							error !== null &&
							"statusCode" in error
								? error.statusCode
								: undefined
						if (statusCode === 404 || statusCode === 410) {
							await prisma.webPushSubscription.delete({
								where: { id: webPushSubscription.id }
							})
						} else {
							retryNeeded = true
						}
					}
				}
			}

			if (retryNeeded) continue
			if (notification.interval > 0) {
				// Update the notification time
				let newNotificationTime = DateTime.fromJSDate(notification.time)
					.plus({ seconds: notification.interval })
					.toJSDate()

				await prisma.notification.update({
					where: { id: notification.id },
					data: { time: newNotificationTime }
				})
			} else {
				await prisma.notification.delete({ where: { id: notification.id } })
			}
		}
	}

	return {
		updateRedisCaches,
		createUserSnapshots,
		createAppUserSnapshots,
		deleteSessions,
		sendNotifications
	}
}
