import { Body, Button, Container, Head, Hr, Html, Img, Link, Preview, Section, Text } from "@react-email/components";
import { theme } from "@/config/theme";
import type { OutputLinkItem } from "@/lib/links";
import { statusEmailColors, statusLabel } from "@/lib/statuses";

// Shared layout for every notification (CLAUDE.md §8.2, refreshed Oct 18,
// letterhead Nov 13): Marketing Support Hub › hub trail, hub icon + name as
// the title, uppercase label, centred message, the
// request's status as a coloured tag, details table, button(s), footer.

// Each footer ends with the hub's name in bold (owner, Nov 13), so a future
// hub's emails read e.g. "…because you filed a content request in Content
// Requests."
export const FOOTERS = {
  team: "You're receiving this because you're on the Marketing Brand team in",
  design: "You're receiving this because you're on the Marketing Design team in",
  requester: "You're receiving this because you filed a design request in",
  reminder: "You're receiving this as a friendly reminder about an upcoming due date in",
} as const;

// Email images load from the live app's public/brand folder (owner, Nov 14),
// so they update with every release and nobody uploads them by hand. Staging
// emails use the live copies too (preview links may need a Vercel login). The
// ?v= tag changes whenever an image does, because email programs (Gmail) keep
// their own copy per address.
const EMAIL_IMAGES = "https://marketing-support-hub.vercel.app/brand";

export function logoUrl() {
  return `${EMAIL_IMAGES}/logo.png?v=008ce0`;
}

// The hub's icon (the palette, as on the "Choose a hub" page).
function hubIconUrl() {
  return `${EMAIL_IMAGES}/creative-hub.png?v=1`;
}

const FONT = "Inter, 'Segoe UI', Helvetica, Arial, sans-serif";

export type Detail = { label: string; value: React.ReactNode };
export type EmailButton = { text: string; href: string };

export function EmailLayout({
  preview,
  label,
  children,
  status,
  details,
  closing,
  button,
  secondaryButton,
  footer,
  hub,
  hubIcon,
}: {
  preview: string;
  label: string;
  children: React.ReactNode;
  // The request's status, shown as a coloured tag before the details.
  status?: string;
  details: Detail[];
  // Text shown after the details block (e.g. "Thank you.").
  closing?: React.ReactNode;
  button: EmailButton;
  secondaryButton?: EmailButton;
  footer: string;
  // Another space in the Marketing Support Hub (e.g. the Social Media Planner,
  // Dec 16) instead of Creative Hub: its name, and no Creative Hub icon.
  hub?: string;
  // That space's icon in public/brand (e.g. "planner.png?v=1", owner Dec 17).
  hubIcon?: string;
}) {
  const tag = status ? statusEmailColors(status) : null;
  const hubName = hub ?? theme.appName;
  const icon = hub ? (hubIcon ? `${EMAIL_IMAGES}/${hubIcon}` : null) : hubIconUrl();
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: "#f3f6fb", fontFamily: FONT, margin: 0, padding: "24px 0" }}>
        <Container style={{ maxWidth: 560, margin: "0 auto", backgroundColor: "#ffffff", borderRadius: 14, overflow: "hidden" }}>
          {/* Letterhead (owner, Nov 13): a blue strip on top, a small
              "Marketing Support Hub › Creative Hub" trail, then the hub's
              icon and name as the title, so the hub stands out and the
              Marketing Support Hub frames it. Tables keep everything in place
              in every email program. */}
          <Section
            style={{
              borderTop: `4px solid ${theme.brand}`,
              borderBottom: "1px solid #e6ecf5",
              padding: "18px 24px 16px",
            }}
          >
            <table cellPadding={0} cellSpacing={0} role="presentation" align="center" style={{ margin: "0 auto 8px" }}>
              <tbody>
                <tr>
                  <td style={{ verticalAlign: "middle", paddingRight: 6 }}>
                    <Img src={logoUrl()} width="18" height="18" alt="" style={{ display: "block", borderRadius: 4 }} />
                  </td>
                  <td style={{ verticalAlign: "middle", fontSize: 12, lineHeight: "18px", color: "#55627a" }}>
                    {theme.suiteName}
                    <span style={{ color: "#8a96ab", padding: "0 8px" }}>›</span>
                    <span style={{ color: theme.brandInk, fontWeight: 600 }}>{hubName}</span>
                  </td>
                </tr>
              </tbody>
            </table>
            <table cellPadding={0} cellSpacing={0} role="presentation" align="center" style={{ margin: "0 auto" }}>
              <tbody>
                <tr>
                  {icon && (
                    <td style={{ verticalAlign: "middle", paddingRight: 8 }}>
                      <Img src={icon} width="30" height="30" alt="" style={{ display: "block" }} />
                    </td>
                  )}
                  <td style={{ verticalAlign: "middle" }}>
                    <Text
                      style={{ margin: 0, fontSize: 26, lineHeight: "32px", fontWeight: 800, color: theme.brandInk }}
                    >
                      {hubName}
                    </Text>
                  </td>
                </tr>
              </tbody>
            </table>
          </Section>
          <Section style={{ padding: "22px 32px 8px", textAlign: "center" }}>
            <Text
              style={{
                margin: "0 0 14px",
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: theme.brandInk,
              }}
            >
              {label}
            </Text>
            {children}
            {tag && (
              <Text style={{ margin: "4px 0 6px", fontSize: 13, color: "#55627a" }}>
                Status:{" "}
                <span
                  style={{
                    display: "inline-block",
                    backgroundColor: tag.bg,
                    color: tag.text,
                    fontWeight: 600,
                    fontSize: 13,
                    padding: "3px 12px",
                    borderRadius: 999,
                  }}
                >
                  {statusLabel(status!)}
                </span>
              </Text>
            )}
          </Section>
          {details.length > 0 && (
          <Section style={{ padding: "8px 32px" }}>
            <table
              cellPadding={0}
              cellSpacing={0}
              role="presentation"
              style={{ width: "100%", backgroundColor: theme.brandSoft, borderRadius: 8, padding: "12px 16px", textAlign: "left" }}
            >
              <tbody>
                {details.map((d) => (
                  <tr key={d.label}>
                    <td style={{ padding: "4px 12px 4px 0", fontSize: 13, color: "#55627a", whiteSpace: "nowrap", verticalAlign: "top" }}>
                      {d.label}
                    </td>
                    <td style={{ padding: "4px 0", fontSize: 13, color: "#152033", fontWeight: 600 }}>{d.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
          )}
          {closing && <Section style={{ padding: "16px 32px 0", textAlign: "center" }}>{closing}</Section>}
          <Section style={{ padding: "20px 32px 28px", textAlign: "center" }}>
            <Button href={button.href} style={buttonStyle(true)}>
              {button.text}
            </Button>
            {secondaryButton && (
              <>
                {" "}
                <Button href={secondaryButton.href} style={{ ...buttonStyle(false), marginLeft: 8 }}>
                  {secondaryButton.text}
                </Button>
              </>
            )}
          </Section>
          <Hr style={{ borderColor: "#e6ecf5", margin: 0 }} />
          <Section style={{ padding: "16px 32px 22px", textAlign: "center" }}>
            <Text style={{ margin: "0 0 8px", fontSize: 12, color: "#55627a" }}>
              {footer} <strong style={{ color: theme.brandInk }}>{hubName}</strong>.
            </Text>
            <Text style={{ margin: 0, fontSize: 11, color: "#8a96ab" }}>
              {theme.suiteName} · {hubName} | {theme.company} · Automated notification | For internal use only
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

function buttonStyle(primary: boolean): React.CSSProperties {
  return {
    backgroundColor: primary ? theme.brand : "#ffffff",
    color: primary ? "#ffffff" : theme.brandInk,
    border: `2px solid ${theme.brand}`,
    fontSize: 14,
    fontWeight: 600,
    padding: "10px 20px",
    borderRadius: 8,
    textDecoration: "none",
    display: "inline-block",
  };
}

export function Paragraph({ children }: { children: React.ReactNode }) {
  return (
    <Text style={{ margin: "0 0 12px", fontSize: 15, lineHeight: "23px", color: "#152033", textAlign: "center" }}>{children}</Text>
  );
}

// Links to Output in the details: "Open Link ↗" for a single unnamed link,
// otherwise each one by its name on its own line (owner, Nov 4).
export function OutputLinksValue({ links }: { links: OutputLinkItem[] }) {
  if (links.length === 0) return <>—</>;
  if (links.length === 1 && !links[0].named) {
    return (
      <Link href={links[0].url} style={{ color: theme.brandInk }}>
        Open Link ↗
      </Link>
    );
  }
  return (
    <>
      {links.map((link, i) => (
        <span key={i}>
          {i > 0 && <br />}
          <Link href={link.url} style={{ color: theme.brandInk }}>
            {link.label} ↗
          </Link>
        </span>
      ))}
    </>
  );
}
