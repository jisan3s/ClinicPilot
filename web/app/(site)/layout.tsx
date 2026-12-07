import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { EmergencyNotice } from "@/components/site/shared";
import "./site.css";

export default function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mintleaf-site">
      <a className="skip-link" href="#site-main">
        Skip to content
      </a>
      <SiteHeader />
      <EmergencyNotice />
      <main id="site-main">{children}</main>
      <SiteFooter />
    </div>
  );
}
