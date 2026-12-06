import { ActionButton, EmailLayout, Paragraph } from "./components.js"

export default function Email(props: {
	name: string
	newEmail: string
	link: string
}) {
	const name = props.name ?? "Name"
	const newEmail = props.newEmail ?? "hello@example.com"
	const link = props.link ?? "https://dav-apps.tech/"

	return (
		<EmailLayout
			preview={`The email address of your dav account was changed to ${newEmail}.`}
			heading="Your email address has changed"
		>
			<Paragraph>Hi {name},</Paragraph>
			<Paragraph>
				the email address of your dav account was changed to{" "}
				<strong>{newEmail}</strong>.
			</Paragraph>
			<Paragraph>
				If you didn't request this change, undo it with the button below.
				Otherwise you can ignore this email.
			</Paragraph>
			<ActionButton href={link}>Undo the change</ActionButton>
		</EmailLayout>
	)
}
