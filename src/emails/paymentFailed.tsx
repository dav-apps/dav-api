import { ActionButton, EmailLayout, Notice, Paragraph } from "./components.js"

export default function Email(props: { name: string }) {
	const name = props.name ?? "Name"

	return (
		<EmailLayout
			preview="Your dav account was moved to the free plan."
			heading="Your subscription has ended"
		>
			<Paragraph>Hi {name},</Paragraph>
			<Notice>
				There was a problem with renewing your subscription. Your account
				was moved to the free plan.
			</Notice>
			<Paragraph>You can subscribe again at any time.</Paragraph>
			<ActionButton href="https://dav-apps.tech/user#plans">
				Manage subscription
			</ActionButton>
		</EmailLayout>
	)
}
