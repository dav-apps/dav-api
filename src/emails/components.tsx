import type { CSSProperties, ReactNode } from "react"
import {
	Body,
	Button,
	Container,
	Head,
	Heading,
	Hr,
	Html,
	Img,
	Link,
	Preview,
	Section,
	Text
} from "@react-email/components"

const websiteUrl = "https://dav-apps.tech"
// Web fonts are not used, as many email clients block them
const font =
	'Inter, "Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif'
const headingFont = `"Space Grotesk", ${font}`

// The colors of the website, see _dav-tokens.scss of dav-website
const colors = {
	background: "#faf8ff",
	card: "#ffffff",
	border: "#e1e2ec",
	text: "#1b1b1f",
	muted: "#44464f",
	subtle: "#757780",
	primary: "#2b5bb4",
	onPrimary: "#ffffff",
	primaryContainer: "#edf0ff",
	onPrimaryContainer: "#001944",
	errorContainer: "#ffedea",
	onErrorContainer: "#410002"
}

// Email clients with a dark mode that support media queries use these colors
const darkModeStyles = `
	:root { color-scheme: light dark; supported-color-schemes: light dark; }
	@media (prefers-color-scheme: dark) {
		.dav-body { background-color: #121316 !important; }
		.dav-logo { filter: brightness(0) invert(1) !important; }
		.dav-card { background-color: #1b1b1f !important; border-color: #44464f !important; }
		.dav-heading, .dav-text { color: #e3e2e6 !important; }
		.dav-muted { color: #c5c6d0 !important; }
		.dav-subtle { color: #919094 !important; }
		.dav-link { color: #b0c6ff !important; }
		.dav-button { background-color: #b0c6ff !important; color: #002d6e !important; }
		.dav-code { background-color: #00429a !important; color: #d9e2ff !important; }
		.dav-notice { background-color: #4f1d1a !important; color: #ffdad6 !important; }
		.dav-divider { border-color: #44464f !important; }
	}
`

/** The frame of every email: logo, card with the heading and the content, footer */
export function EmailLayout(props: {
	preview: string
	heading: string
	children: ReactNode
}) {
	return (
		<Html lang="en">
			<Head>
				<meta name="color-scheme" content="light dark" />
				<meta name="supported-color-schemes" content="light dark" />
				<style>{darkModeStyles}</style>
			</Head>
			<Preview>{props.preview}</Preview>
			<Body
				className="dav-body"
				style={{
					margin: "0",
					padding: "0",
					backgroundColor: colors.background,
					fontFamily: font
				}}
			>
				<Section
					className="dav-body"
					style={{
						backgroundColor: colors.background,
						padding: "40px 12px"
					}}
				>
					<Container style={{ maxWidth: "560px", margin: "0 auto" }}>
						<Section
							style={{ textAlign: "center", paddingBottom: "24px" }}
						>
							<Link href={websiteUrl} target="_blank">
								<Img
									src={`${websiteUrl}/assets/images/dav-logo.png`}
									width="48"
									height="48"
									alt="dav"
									className="dav-logo"
									style={{ display: "inline-block" }}
								/>
							</Link>
						</Section>

						<Section
							className="dav-card"
							style={{
								backgroundColor: colors.card,
								border: `1px solid ${colors.border}`,
								borderRadius: "24px",
								padding: "40px 36px"
							}}
						>
							<Heading
								as="h1"
								className="dav-heading"
								style={{
									margin: "0 0 24px",
									fontFamily: headingFont,
									fontSize: "28px",
									fontWeight: "300",
									lineHeight: "1.25",
									color: colors.text
								}}
							>
								{props.heading}
							</Heading>
							{props.children}
							<Paragraph style={{ margin: "32px 0 0" }}>
								Kind regards
								<br />
								The dav team
							</Paragraph>
						</Section>

						<Section
							style={{ padding: "24px 16px 0", textAlign: "center" }}
						>
							<Text
								className="dav-subtle"
								style={{
									margin: "0",
									fontSize: "13px",
									lineHeight: "1.6",
									color: colors.subtle
								}}
							>
								You receive this email because of your account at dav.
								<br />
								<FooterLink href={websiteUrl}>dav-apps.tech</FooterLink>
								{" · "}
								<FooterLink href={`${websiteUrl}/privacy`}>
									Privacy Policy
								</FooterLink>
							</Text>
						</Section>
					</Container>
				</Section>
			</Body>
		</Html>
	)
}

function FooterLink(props: { href: string; children: ReactNode }) {
	return (
		<Link
			href={props.href}
			target="_blank"
			className="dav-subtle"
			style={{ color: colors.subtle, textDecoration: "underline" }}
		>
			{props.children}
		</Link>
	)
}

export function Paragraph(props: {
	children: ReactNode
	muted?: boolean
	style?: CSSProperties
}) {
	return (
		<Text
			className={props.muted ? "dav-muted" : "dav-text"}
			style={{
				margin: "0 0 16px",
				fontSize: props.muted ? "14px" : "16px",
				lineHeight: "1.6",
				color: props.muted ? colors.muted : colors.text,
				...props.style
			}}
		>
			{props.children}
		</Text>
	)
}

/** A link inside a paragraph */
export function TextLink(props: { href: string; children: ReactNode }) {
	return (
		<Link
			href={props.href}
			target="_blank"
			className="dav-link"
			style={{ color: colors.primary, textDecoration: "underline" }}
		>
			{props.children}
		</Link>
	)
}

/** The main action of an email, with the link as text for clients that block buttons */
export function ActionButton(props: { href: string; children: ReactNode }) {
	return (
		<>
			<Section style={{ padding: "8px 0 24px" }}>
				<Button
					href={props.href}
					target="_blank"
					className="dav-button"
					style={{
						display: "inline-block",
						backgroundColor: colors.primary,
						color: colors.onPrimary,
						fontFamily: font,
						fontSize: "15px",
						fontWeight: "500",
						lineHeight: "1",
						borderRadius: "999px",
						padding: "14px 28px",
						textDecoration: "none"
					}}
				>
					{props.children}
				</Button>
			</Section>
			<Hr
				className="dav-divider"
				style={{ borderColor: colors.border, margin: "0 0 16px" }}
			/>
			<Paragraph muted>
				If the button doesn't work, copy this link into your browser:
				<br />
				<Link
					href={props.href}
					target="_blank"
					className="dav-link"
					style={{ color: colors.primary, wordBreak: "break-all" }}
				>
					{props.href}
				</Link>
			</Paragraph>
		</>
	)
}

/** A one-time code, large and easy to copy */
export function CodeBox(props: { code: string }) {
	return (
		<Section style={{ padding: "8px 0 24px" }}>
			<Text
				className="dav-code"
				style={{
					margin: "0",
					backgroundColor: colors.primaryContainer,
					color: colors.onPrimaryContainer,
					borderRadius: "16px",
					padding: "20px 16px",
					textAlign: "center",
					fontFamily: headingFont,
					fontSize: "36px",
					fontWeight: "500",
					letterSpacing: "10px",
					lineHeight: "1.2"
				}}
			>
				{props.code}
			</Text>
		</Section>
	)
}

/** Highlights a problem the user has to take care of */
export function Notice(props: { children: ReactNode }) {
	return (
		<Text
			className="dav-notice"
			style={{
				margin: "0 0 16px",
				backgroundColor: colors.errorContainer,
				color: colors.onErrorContainer,
				borderRadius: "16px",
				padding: "16px 20px",
				fontSize: "15px",
				lineHeight: "1.6"
			}}
		>
			{props.children}
		</Text>
	)
}
