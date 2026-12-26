import { useTranslation } from "react-i18next";
import LandingFamilyTree from "./LandingFamilyTree";
import LandingLink from "../landing/LandingLink";
import LazyImage from "../landing/LazyImage";
import useLandingContent from "../landing/useLandingContent";
import { sectionOf, mergeSectionText, mergeItems, itemKey, DEFAULT_FEATURES_IMAGE, DEFAULT_DEMO_BUTTONS } from "../landing/landingContent";

export default function LandingFeatureSection() {
  const { t } = useTranslation();
  const { content } = useLandingContent();
  const section = sectionOf(content, "features");

  const defaultFeatures = [
    { icon: "bolt", title: t("public.features.advanced.items.auto.title"), body: t("public.features.advanced.items.auto.desc") },
    { icon: "notifications_active", title: t("public.features.advanced.items.events.title"), body: t("public.features.advanced.items.events.desc") },
    { icon: "security", title: t("public.features.advanced.items.security.title"), body: t("public.features.advanced.items.security.desc") },
  ];
  const features = mergeItems(section, defaultFeatures);
  const merged = mergeSectionText(section, {
    tag: t("public.features.advanced.tag"),
    title: t("public.features.advanced.title"),
    image_url: DEFAULT_FEATURES_IMAGE,
  });

  return (
    <>
      <section className="landing-feature-demo" id="loi-ich">
        <div className="container landing-feature-grid">
          <div className="feature-detail-copy">
            <h2>{t("public.features.demo.title")}</h2>
            <p>{t("public.features.demo.desc")}</p>
            <div className="feature-detail-actions">
              {DEFAULT_DEMO_BUTTONS.map(([id, icon, url]) => (
                <LandingLink key={id} href={url}>
                  <span className="material-symbols-outlined" aria-hidden="true">{icon}</span>
                  {t(`public.features.demo.${id}`)}
                </LandingLink>
              ))}
            </div>
            <ul className="feature-detail-points">
              <li>{t("public.features.demo.point1")}</li>
              <li>{t("public.features.demo.point2")}</li>
            </ul>
          </div>
          <div className="landing-feature-tree-card"><LandingFamilyTree compact /></div>
        </div>
      </section>
      <section className="features-section" id="tin-tuc">
        <div className="container two-col">
          <LazyImage src={merged.image_url} alt={merged.title} />
          <div>
            <span className="section-tag">{merged.tag}</span>
            <h3>{merged.title}</h3>
            <div className="feature-list">
              {features.map((item, index) => (
                <article key={itemKey(item, index)}>
                  <span className="material-symbols-outlined">{item.icon}</span>
                  <div><h4>{item.title}</h4><p>{item.body}</p></div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
