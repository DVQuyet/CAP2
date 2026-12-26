import { useTranslation, Trans } from "react-i18next";
import AOS from "aos";
import "aos/dist/aos.css";
import LandingFamilyTree from "./LandingFamilyTree";
import LandingLink from "../landing/LandingLink";
import { withLinks } from "../landing/landingLinks";
import useLandingContent from "../landing/useLandingContent";
import { sectionOf, mergeItems, pickText, linesOf, isSafeLink } from "../landing/landingContent";

// Trang chủ là chunk tải lười nên AOS chỉ về khi vào trang này; CSS về cùng lúc nên chữ không nháy trước hiệu ứng.
AOS.init({ duration: 850, easing: "ease-out-cubic", once: false, mirror: true, offset: 80 });

export default function HeroBanner() {
  const { t } = useTranslation();
  const { content } = useLandingContent();
  const section = sectionOf(content, "hero");

  const title = pickText(section?.title, "");
  const subtitle = pickText(section?.body, t("public.hero.subtitle"));
  const defaultButtons = [
    { id: "explore", link_label: t("public.hero.explore"), link_url: "/register" },
    { id: "create", link_label: t("public.hero.createClan"), link_url: "/clan-register" },
  ];
  const buttons = withLinks(mergeItems(section, defaultButtons), defaultButtons);

  // Ảnh nền do admin đặt thay cho ảnh mặc định trong CSS (giữ nguyên lớp phủ và gradient dự phòng).
  const bannerStyle = isSafeLink(section?.image_url)
    ? { background: `url("${section.image_url}") center top / cover no-repeat, linear-gradient(135deg, #4b0404 0%, var(--color-maroon) 45%, #560505 100%)` }
    : undefined;

  return (
    <section className="hero-banner" style={bannerStyle}>
      <div className="hero-overlay" />
      <div className="hero-content">
        <div className="hero-left" data-aos="slide-right" data-aos-delay="120" data-aos-duration="1500">
          <h1 className="hero-title" data-aos="slide-right" data-aos-delay="180" data-aos-duration="1500">
            {title ? (
              linesOf(title).map((line, index) => (
                <span key={index}>{index > 0 && <br />}{line}</span>
              ))
            ) : (
              <Trans i18nKey="public.hero.title" />
            )}
          </h1>
          <p data-aos="slide-right" data-aos-delay="260" data-aos-duration="1500">
            {subtitle}
          </p>
          <div className="hero-cta" data-aos="slide-up" data-aos-delay="340" data-aos-duration="1500">
            {buttons.map((button, index) => (
              <LandingLink key={button.id ?? index} href={button.link_url}>{button.link_label}</LandingLink>
            ))}
          </div>
        </div>
        <div className="hero-right"><LandingFamilyTree /></div>
      </div>
    </section>
  );
}
