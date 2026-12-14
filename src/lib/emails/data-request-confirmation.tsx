import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "react-email";
import { emailTranslations } from "@/lib/emails/translations";
import { FALLBACK_STORE_NAME, getStoreUrl } from "@/lib/store";

interface DataRequestConfirmationEmailProps {
  confirmUrl: string;
  kind: "access" | "erasure";
  storeName?: string;
  storeUrl?: string;
  locale?: string | null;
}

export function DataRequestConfirmationEmail({
  confirmUrl,
  kind,
  storeName = FALLBACK_STORE_NAME,
  storeUrl = getStoreUrl(),
  locale,
}: DataRequestConfirmationEmailProps) {
  const { locale: lang, t } = emailTranslations(locale);
  const title = t(`dataRequest.${kind}.heading`);

  return (
    <Html lang={lang}>
      <Head />
      <Preview>
        {title} - {storeName}
      </Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={heading}>{title}</Heading>
          <Text style={paragraph}>{t(`dataRequest.${kind}.body`)}</Text>

          <Section style={buttonSection}>
            <Button href={confirmUrl} style={button}>
              {t("dataRequest.button")}
            </Button>
          </Section>

          <Text style={paragraph}>{t("copyLink")}</Text>
          <Text style={linkText}>{confirmUrl}</Text>

          <Hr style={hr} />

          <Text style={disclaimer}>{t("dataRequest.disclaimer")}</Text>

          <Text style={footer}>
            {storeName}
            {storeUrl && (
              <>
                {" - "}
                <Link href={storeUrl} style={footerLink}>
                  {storeUrl.replace(/^https?:\/\//, "")}
                </Link>
              </>
            )}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const main: React.CSSProperties = {
  backgroundColor: "#f6f9fc",
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
};

const container: React.CSSProperties = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "40px 20px",
  maxWidth: "600px",
};

const heading: React.CSSProperties = {
  fontSize: "24px",
  fontWeight: "bold",
  color: "#111827",
  marginBottom: "8px",
};

const paragraph: React.CSSProperties = {
  fontSize: "14px",
  lineHeight: "24px",
  color: "#6b7280",
};

const buttonSection: React.CSSProperties = {
  textAlign: "center" as const,
  margin: "24px 0",
};

const button: React.CSSProperties = {
  backgroundColor: "#111827",
  borderRadius: "6px",
  color: "#ffffff",
  fontSize: "14px",
  fontWeight: "500",
  padding: "12px 24px",
  textDecoration: "none",
  display: "inline-block",
};

const linkText: React.CSSProperties = {
  fontSize: "12px",
  color: "#6b7280",
  wordBreak: "break-all" as const,
};

const hr: React.CSSProperties = {
  borderColor: "#e5e7eb",
  margin: "24px 0",
};

const disclaimer: React.CSSProperties = {
  fontSize: "12px",
  color: "#9ca3af",
  lineHeight: "20px",
};

const footer: React.CSSProperties = {
  fontSize: "12px",
  color: "#9ca3af",
  textAlign: "center" as const,
};

const footerLink: React.CSSProperties = {
  color: "#9ca3af",
  textDecoration: "underline",
};
