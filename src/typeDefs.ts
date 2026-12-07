export const typeDefs = `#graphql
	scalar JSON
	scalar JSONObject

	type Query {
		retrieveApp(id: Int!): App
		listApps(
			published: Boolean
			limit: Int
			offset: Int
		): AppList!
		listAppUserSnapshots(
			appId: Int!
			start: Int
			end: Int
		): AppUserSnapshotList!
		listUserSnapshots(
			start: Int
			end: Int
		): UserSnapshotList!
		retrieveUser: User
		retrieveUserById(id: Int!): User
		isEmailInUse(email: String!): Boolean!
		retrieveDev: Dev
		retrieveTable(name: String!): Table
		retrieveTableObject(uuid: String!): TableObject
		listTableObjectsByProperty(
			userId: Int
			appId: Int!
			tableName: String
			propertyName: String!
			propertyValue: String!
			exact: Boolean
			limit: Int
			offset: Int
		): TableObjectList!
		listNotifications: NotificationList!
		listPurchasesOfTableObject(uuid: String!): PurchaseList!
		retrieveOrder(uuid: String!): Order
		listOrders(
			status: [OrderStatus!]
			limit: Int
			offset: Int
		): OrderList!
		listShippingAddresses(
			userId: Int!
			limit: Int
			offset: Int
		): ShippingAddressList!
		retrieveWebPushSubscription(uuid: String!): WebPushSubscription
	}

	type Mutation {
		createUser(
			email: String!
			firstName: String!
			password: String!
			appId: Int!
			apiKey: String!
			deviceName: String
			deviceOs: String
		): CreateUserResult!
		updateUser(
			email: String
			firstName: String
			password: String
		): User!
		sendConfirmationEmailForUser(id: Int!): User!
		sendPasswordResetEmailForUser(email: String!): User!
		sendLoginCodeEmailForUser(email: String!): User!
		confirmUser(
			id: Int!
			emailConfirmationToken: String!
		): User!
		saveNewEmailOfUser(
			id: Int!
			emailConfirmationToken: String!
		): User!
		saveNewPasswordOfUser(
			id: Int!
			passwordConfirmationToken: String!
		): User!
		resetEmailOfUser(
			id: Int!
			emailConfirmationToken: String!
		): User!
		setPasswordOfUser(
			id: Int!
			password: String!
			passwordConfirmationToken: String
		): User!
		createSession(
			email: String!
			password: String!
			appId: Int!
			apiKey: String!
			deviceName: String
			deviceOs: String
		): SessionResult!
		createSessionWithLoginCode(
			email: String!
			code: String!
			appId: Int!
			apiKey: String!
			deviceName: String
			deviceOs: String
		): SessionResult!
		createSessionWithIdentityProvider(
			provider: IdentityProvider!
			idToken: String!
			nonce: String
			firstName: String
			appId: Int!
			apiKey: String!
			deviceName: String
			deviceOs: String
		): SessionResult!
		createSessionFromAccessToken(
			accessToken: String!
			appId: Int!
			apiKey: String!
			deviceName: String
			deviceOs: String
		): SessionResult!
		renewSession: SessionResult!
		deleteSession: SessionResult!
		createUserIdentity(
			provider: IdentityProvider!
			idToken: String!
			nonce: String
		): UserIdentity!
		updateApp(
			id: Int!
			name: String
			description: String
			published: Boolean
			webLink: String
			googlePlayLink: String
			microsoftStoreLink: String
		): App!
		createTableObject(
			uuid: String
			tableId: Int!
			file: Boolean
			ext: String
			properties: JSONObject
		): TableObject!
		updateTableObject(
			uuid: String!
			ext: String
			properties: JSONObject
		): TableObject!
		deleteTableObject(uuid: String!): TableObject!
		setTableObjectPrice(
			tableObjectUuid: String!
			price: Int!
			currency: Currency!
			type: TableObjectPriceType!
		): TableObjectPrice
		createTableObjectUserAccess(
			tableObjectUuid: String!
			tableAlias: Int
		): TableObjectUserAccess!
		deleteTableObjectUserAccess(
			tableObjectUuid: String!
		): TableObjectUserAccess!
		createNotification(
			uuid: String
			time: Int!
			interval: Int!
			title: String!
			body: String!
			icon: String
			image: String
			href: String
		): Notification!
		createNotificationForUser(
			uuid: String
			userId: Int!
			appId: Int!
			time: Int!
			interval: Int!
			title: String!
			body: String!
			icon: String
			image: String
			href: String
		): Notification!
		updateNotification(
			uuid: String!
			time: Int
			interval: Int
			title: String
			body: String
			icon: String
			image: String
			href: String
		): Notification!
		deleteNotification(uuid: String!): Notification!
		createWebPushSubscription(
			uuid: String
			endpoint: String!
			p256dh: String!
			auth: String!
		): WebPushSubscription!
		deleteWebPushSubscription(uuid: String!): WebPushSubscription!
		createWebsocketConnection: WebsocketConnection!
		createSubscriptionCheckoutSession(
			plan: Plan!
			successUrl: String!
			cancelUrl: String!
		): CheckoutSession
		createPaymentCheckoutSession(
			tableObjectUuid: String!
			type: TableObjectPriceType!
			price: Int
			currency: Currency
			productName: String!
			productImage: String!
			shippingRate: ShippingRate
			collectShippingAddress: Boolean
			successUrl: String!
			cancelUrl: String!
		): CheckoutSession
		createCustomerPortalSession: CustomerPortalSession!
		createPurchase(tableObjectUuid: String!): Purchase
		updateOrder(
			uuid: String!
			status: OrderStatus
			dhlTrackingCode: String
		): Order
	}

	type App {
		id: Int!
		name: String!
		description: String
		published: Boolean
		webLink: String
		googlePlayLink: String
		microsoftStoreLink: String
		tables: TableList!
	}

	type AppList {
		total: Int!
		items: [App!]!
	}

	type AppUserSnapshot {
		time: String!
		dailyActive: Int!
		weeklyActive: Int!
		monthlyActive: Int!
		yearlyActive: Int!
		freePlan: Int!
		plusPlan: Int!
		proPlan: Int!
		emailConfirmed: Int!
		emailUnconfirmed: Int!
		emailLogin: Int!
		googleLogin: Int!
		appleLogin: Int!
	}

	type AppUserSnapshotList {
		total: Int!
		items: [AppUserSnapshot!]!
	}

	type UserSnapshot {
		time: String!
		dailyActive: Int!
		weeklyActive: Int!
		monthlyActive: Int!
		yearlyActive: Int!
		freePlan: Int!
		plusPlan: Int!
		proPlan: Int!
		emailConfirmed: Int!
		emailUnconfirmed: Int!
		emailLogin: Int!
		googleLogin: Int!
		appleLogin: Int!
	}

	type UserSnapshotList {
		total: Int!
		items: [UserSnapshot!]!
	}

	type Dev {
		id: Int!
		apps: AppList!
	}

	type Provider {
		id: Int!
	}

	type User {
		id: Int!
		email: String!
		firstName: String!
		confirmed: Boolean!
		hasPassword: Boolean!
		totalStorage: Float!
		usedStorage: Float!
		stripeCustomerId: String
		plan: Plan!
		subscriptionStatus: SubscriptionStatus!
		periodEnd: String
		dev: Dev
		provider: Provider
		profileImage: UserProfileImage!
		apps: AppList!
	}

	type UserProfileImage {
		url: String!
		etag: String!
	}

	type Table {
		id: Int!
		name: String!
		etag: String
		tableObjects(
			limit: Int
			offset: Int
		): TableObjectList!
	}

	type TableList {
		total: Int!
		items: [Table!]!
	}

	type TableObject {
		uuid: String!
		user: User!
		table: Table!
		fileUrl: String
		etag: String
		properties: JSONObject!
	}

	type TableObjectList {
		total: Int!
		items: [TableObject!]!
	}

	type TableObjectPrice {
		tableObject: TableObject!
		price: Int!
		currency: Currency!
		type: TableObjectPriceType!
	}

	type TableObjectUserAccess {
		tableAlias: Int
	}

	type Notification {
		uuid: String!
		time: String!
		interval: Int!
		title: String!
		body: String!
	}

	type NotificationList {
		total: Int!
		items: [Notification!]!
	}

	type Purchase {
		uuid: String!
		price: Int!
		currency: Currency!
	}

	type PurchaseList {
		total: Int!
		items: [Purchase!]!
	}

	type Order {
		uuid: String!
		user: User!
		tableObject: TableObject!
		shippingAddress: ShippingAddress
		paymentIntentId: String
		price: Int!
		currency: Currency!
		status: OrderStatus!
		dhlTrackingCode: String
	}

	type OrderList {
		total: Int!
		items: [Order!]!
	}

	type ShippingAddress {
		uuid: String!
		name: String
		email: String
		phone: String
		city: String
		country: String
		line1: String
		line2: String
		postalCode: String
		state: String
	}

	type ShippingAddressList {
		total: Int!
		items: [ShippingAddress!]!
	}

	type WebPushSubscription {
		uuid: String!
		endpoint: String!
		p256dh: String!
		auth: String!
	}

	type WebsocketConnection {
		token: String!
	}

	type CheckoutSession {
		url: String!
	}

	type CustomerPortalSession {
		url: String!
	}

	type CreateUserResult {
		user: User!
		accessToken: String!
		websiteAccessToken: String
	}

	type SessionResult {
		accessToken: String!
		websiteAccessToken: String
	}

	type UserIdentity {
		id: Int!
		provider: IdentityProvider!
		email: String
	}

	input ShippingRate {
		name: String!
		price: Int!
	}

	enum Plan {
		FREE
		PLUS
		PRO
	}

	enum SubscriptionStatus {
		ACTIVE
		ENDING
	}

	enum Currency {
		EUR
	}

	enum TableObjectPriceType {
		PURCHASE
		ORDER
	}

	enum OrderStatus {
		CREATED
		PREPARATION
		SHIPPED
	}

	enum IdentityProvider {
		GOOGLE
		APPLE
	}
`
