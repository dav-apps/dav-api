import { ActionButton, EmailLayout, Paragraph } from "./components.js"

export default function Email(props: { name: string; link: string }) {
	const name = props.name ?? "Name"
	const link = props.link ?? "https://dav-apps.tech/"

	return (
		<EmailLayout
			preview="Confirm the new password of your dav account."
			heading="Confirm your new password"
		>
			<Paragraph>Hi {name},</Paragraph>
			<Paragraph>
				you've changed the password of your dav account. Please confirm the
				new password to use it from now on.
			</Paragraph>
			<ActionButton href={link}>Confirm password</ActionButton>
			<Paragraph muted>
				If you didn't change your password, you can ignore this email. Your
				current password stays the same.
			</Paragraph>
		</EmailLayout>
	)
}
