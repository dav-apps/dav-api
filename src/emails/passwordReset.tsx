import { ActionButton, EmailLayout, Paragraph } from "./components.js"

export default function Email(props: { name: string; link: string }) {
	const name = props.name ?? "Name"
	const link = props.link ?? "https://dav-apps.tech/"

	return (
		<EmailLayout
			preview="Choose a new password for your dav account."
			heading="Reset your password"
		>
			<Paragraph>Hi {name},</Paragraph>
			<Paragraph>
				we received a request to reset the password of your dav account.
				Click the button to choose a new password.
			</Paragraph>
			<ActionButton href={link}>Set a new password</ActionButton>
			<Paragraph muted>
				If you didn't request this, you can ignore this email. Your password
				stays the same.
			</Paragraph>
		</EmailLayout>
	)
}
