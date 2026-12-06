import { Html, Body, Text } from "@react-email/components"
import { Logo } from "./components.js"

export default function Email(props: { name: string; code: string }) {
	const name = props.name ?? "Name"
	const code = props.code ?? "123456"

	return (
		<Html>
			<Body>
				<Logo />

				<Text style={{ marginBottom: "8px" }}>Hi {name},</Text>
				<Text style={{ marginTop: "0", marginBottom: "0" }}>
					Use the following code to log in to dav:
				</Text>
				<Text
					style={{
						fontSize: "28px",
						fontWeight: "bold",
						letterSpacing: "6px",
						margin: "16px 0"
					}}
				>
					{code}
				</Text>
				<Text style={{ marginTop: "0", marginBottom: "0" }}>
					The code is valid for 10 minutes. If you didn't try to log in,
					you can ignore this email.
				</Text>

				<Text style={{ marginBottom: "8px" }}>Kind regards</Text>
				<Text style={{ marginTop: "0" }}>The dav team</Text>
			</Body>
		</Html>
	)
}
