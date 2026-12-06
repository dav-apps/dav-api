import { ActionButton, EmailLayout, Notice, Paragraph } from "./components.js"

export default function Email(props: { name: string; plan: number }) {
	const name = props.name ?? "Name"
	const plan = props.plan == 2 ? "Pro" : "Plus"

	return (
		<EmailLayout
			preview={`Please update your payment method to continue using dav ${plan}.`}
			heading="Your subscription couldn't be renewed"
		>
			<Paragraph>Hi {name},</Paragraph>
			<Notice>
				There was a problem with renewing your dav {plan} subscription.
			</Notice>
			<Paragraph>
				Please update your payment method to continue using dav {plan}.
			</Paragraph>
			<ActionButton href="https://dav-apps.tech/user#plans">
				Manage subscription
			</ActionButton>
		</EmailLayout>
	)
}
