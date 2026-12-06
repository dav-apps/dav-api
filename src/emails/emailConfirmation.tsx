import { ActionButton, EmailLayout, Paragraph } from "./components.js"

export default function Email(props: { name: string; link: string }) {
	const name = props.name ?? "Name"
	const link = props.link ?? "https://dav-apps.tech/"

	return (
		<EmailLayout
			preview="Confirm your email address to finish setting up your dav account."
			heading={`Welcome to dav, ${name}!`}
		>
			<Paragraph>
				Thanks for signing up. Please confirm your email address so that
				your account is ready to use.
			</Paragraph>
			<ActionButton href={link}>Confirm email address</ActionButton>
		</EmailLayout>
	)
}
