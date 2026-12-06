import { CodeBox, EmailLayout, Paragraph } from "./components.js"

export default function Email(props: { name: string; code: string }) {
	const name = props.name ?? "Name"
	const code = props.code ?? "123456"

	return (
		<EmailLayout
			preview={`${code} is your login code for dav.`}
			heading="Your login code"
		>
			<Paragraph>Hi {name},</Paragraph>
			<Paragraph>use this code to log in to dav:</Paragraph>
			<CodeBox code={code} />
			<Paragraph muted>
				The code is valid for 10 minutes. If you didn't try to log in, you
				can ignore this email.
			</Paragraph>
		</EmailLayout>
	)
}
