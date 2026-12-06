import { ActionButton, EmailLayout, Paragraph } from "./components.js"

export default function Email(props: { name: string; link: string }) {
	const name = props.name ?? "Name"
	const link = props.link ?? "https://dav-apps.tech/"

	return (
		<EmailLayout
			preview="Confirm that you want to use this email address for your dav account."
			heading="Confirm your new email address"
		>
			<Paragraph>Hi {name},</Paragraph>
			<Paragraph>
				please confirm that you want to use this email address for your dav
				account from now on.
			</Paragraph>
			<ActionButton href={link}>Confirm email address</ActionButton>
			<Paragraph muted>
				If you didn't request this change, you can ignore this email.
			</Paragraph>
		</EmailLayout>
	)
}
