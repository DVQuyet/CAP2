import { LANDING_KEYS } from "./landingSections.js";

export const DEFAULT_ABOUT_IMAGE =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuDjOO8FqGtyciLc_RM3yjBdnFgPaDBtd8F1gqaozi4SwM4G2w-QvhSnWwixZcPdS8NKiAhWZOFwrqY47U0lPpby__qL1W4NzdvNVDQUR_XEdqRLMh8M_97Qbps5y-9DTcqikY3n4NXF4aSkatMZloTl9-ATAlMQsdYCkdjdcxBcWNtshvYvrb5Ix4qbApN9y1mKbD93z1Y1E2CynGl0qJ1mlAOIvUExbF4rh_jb2abE4zBAAqIHi2km4lGf3RSKC_vSkTW7AA310wYh";
export const DEFAULT_FEATURES_IMAGE =
  "https://lh3.googleusercontent.com/aida-public/AB6AXuAd6zBRvZR3R4FNjtUr2lLEx9nhgeCvjODU75n1JNSZXsYbZbBF_gkjblSR6pitSFdONbGyENkDH6yqIi4uS-Ykb6p6ILCjP0nXnqvGTlFy9hTWmvVSDjpMIx7HWlHJsTVzyp8Eupx2Tm3Xyjng359b4cGX8X6_EDIt4xaLllWGrajQxWqaRni5VzHCLHVKEAERaVpCv2KL8n9_4GnV-fPjGCzGNfAwYlnkE_xJidn-Rg1rLL1S3goPoSirM6dhlbwjipscoiT16iOH";

export const DEFAULT_FEATURE_ICONS = [
  ["auto", "bolt"],
  ["events", "notifications_active"],
  ["security", "security"],
];
export const DEFAULT_STATS = [
  ["clans", "1,200+"],
  ["members", "500k+"],
  ["documents", "250k+"],
  ["provinces", "63"],
];
export const DEFAULT_NEWS = [
  ["f0", "https://images.unsplash.com/photo-1495020689067-958852a7765e?auto=format&fit=crop&w=900&q=80"],
  ["f1", "https://images.unsplash.com/photo-1505798577917-a65157d3320a?auto=format&fit=crop&w=900&q=80"],
  ["f2", "https://images.unsplash.com/photo-1518895949257-7621c3c786d7?auto=format&fit=crop&w=900&q=80"],
  ["f3", "/backgroundbanner.webp"],
];
export const DEFAULT_NEWS_LATEST = [
  ["l0", "https://images.unsplash.com/photo-1495020689067-958852a7765e?auto=format&fit=crop&w=220&q=80"],
  ["l1", "https://images.unsplash.com/photo-1517048676732-d65bc937f952?auto=format&fit=crop&w=220&q=80"],
  ["l2", "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=220&q=80"],
];
export const DEFAULT_NEWS_CATEGORIES = [
  ["history", 28],
  ["rituals", 19],
  ["tech", 14],
  ["people", 8],
];
export const DEFAULT_BENEFIT_CARDS = [
  ["connection", "groups"],
  ["preservation", "menu_book"],
  ["education", "school"],
];
export const DEFAULT_BENEFIT_REASONS = [
  ["ai", "tips_and_updates"],
  ["security", "verified_user"],
  ["reminder", "diversity_3"],
  ["storage", "history_edu"],
];
export const DEFAULT_DEMO_BUTTONS = [
  ["viewImage", "image", "/register"],
  ["createGenerations", "account_tree", "/clan-register"],
];
export const DEFAULT_VIDEOS = ["v1", "v2", "v3"];
// Email liên hệ hiện có trong chân trang (của chủ website, công khai).
export const DEFAULT_CONTACT_EMAIL = "dinhvietquyet984@gmail.com";
export const DEFAULT_FOOTER_LINKS = [
  ["privacy", "/privacy-policy"],
  ["terms", "/terms"],
  ["deleteData", "/delete-data"],
];
export const SOCIAL_ICONS = ["facebook", "youtube", "tiktok", "zalo", "instagram", "x", "linkedin", "telegram", "other"];
export const CONTACT_ICONS = ["location_on", "call", "mail"];

export const DEFAULT_GUIDE_STEPS = [
  ["step1", "group_add"],
  ["step2", "person_add"],
  ["step3", "schema"],
  ["step4", "cloud_upload"],
  ["step5", "mail_outline"],
  ["step6", "calendar_today"],
];

const blankItem = { title: "", body: "", meta: "", link_label: "", link_url: "", image_url: "", icon: "" };

// Nội dung mặc định (i18n) của từng mục theo một ngôn ngữ, cùng dạng với dữ liệu API công khai.
// t(key) trả chuỗi theo ngôn ngữ đang xét.
export function buildDefaultSection(key, t) {
  switch (key) {
    case "hero":
      return {
        title: String(t("public.hero.title")).replace(/<br\s*\/?>/gi, "\n"),
        body: t("public.hero.subtitle"),
        items: [
          { ...blankItem, link_label: t("public.hero.explore"), link_url: "/register" },
          { ...blankItem, link_label: t("public.hero.createClan"), link_url: "/clan-register" },
        ],
      };
    case "about":
      return {
        tag: t("public.about.tag"),
        title: t("public.about.title"),
        body: `${t("public.about.p1")}\n\n${t("public.about.p2")}`,
        quote: t("public.about.quote"),
        image_url: DEFAULT_ABOUT_IMAGE,
        items: null,
      };
    case "features":
      return {
        tag: t("public.features.advanced.tag"),
        title: t("public.features.advanced.title"),
        image_url: DEFAULT_FEATURES_IMAGE,
        items: DEFAULT_FEATURE_ICONS.map(([id, icon]) => ({
          ...blankItem,
          title: t(`public.features.advanced.items.${id}.title`),
          body: t(`public.features.advanced.items.${id}.desc`),
          icon,
        })),
      };
    case "stats":
      return {
        items: DEFAULT_STATS.map(([id, value]) => ({ ...blankItem, title: t(`public.stats.${id}`), meta: value })),
      };
    case "news":
      return {
        items: DEFAULT_NEWS.map(([id, image]) => ({
          ...blankItem,
          title: t(`public.news.items.${id}.title`),
          body: t(`public.news.items.${id}.desc`),
          meta: t(`public.news.items.${id}.date`),
          image_url: image,
        })),
      };
    case "guide":
      return {
        items: DEFAULT_GUIDE_STEPS.map(([id, icon]) => ({
          ...blankItem,
          title: t(`public.guide.steps.${id}.title`),
          body: t(`public.guide.steps.${id}.desc`),
          icon,
        })),
      };
    case "demo":
      return {
        title: t("public.features.demo.title"),
        body: t("public.features.demo.desc"),
        quote: [1, 2, 3].map((n) => t(`public.features.demo.point${n}`)).join("\n"),
        items: DEFAULT_DEMO_BUTTONS.map(([id, icon, url]) => ({ ...blankItem, icon, link_label: t(`public.features.demo.${id}`), link_url: url })),
      };
    default:
      return buildPageSection(key, t);
  }
}

function buildPageSection(key, t) {
  switch (key) {
    case "benefits":
      return {
        title: t("public.benefits.title"),
        body: t("public.benefits.subtitle"),
        items: DEFAULT_BENEFIT_CARDS.map(([id, icon]) => ({
          ...blankItem,
          icon,
          title: t(`public.benefits.cards.${id}.title`),
          body: t(`public.benefits.cards.${id}.desc`),
        })),
      };
    case "benefits_why":
      return {
        title: t("public.benefits.why.title"),
        items: DEFAULT_BENEFIT_REASONS.map(([id, icon]) => ({
          ...blankItem,
          icon,
          title: t(`public.benefits.why.items.${id}.title`),
          body: t(`public.benefits.why.items.${id}.desc`),
        })),
      };
    case "news_latest":
      return {
        title: t("public.news.featured"),
        items: DEFAULT_NEWS_LATEST.map(([id, image]) => ({ ...blankItem, title: t(`public.news.items.${id}.title`), image_url: image })),
      };
    case "news_categories":
      return {
        title: t("public.news.categories"),
        items: DEFAULT_NEWS_CATEGORIES.map(([id, count]) => ({ ...blankItem, title: t(`public.news.categoryList.${id}`), meta: String(count) })),
      };
    case "news_subscribe":
      return {
        tag: t("public.news.subscribe.placeholder"),
        title: t("public.news.subscribe.title"),
        body: t("public.news.subscribe.desc"),
        quote: t("public.news.subscribe.submit"),
      };
    case "guide_videos":
      return {
        title: t("public.guide.videoTitle"),
        items: DEFAULT_VIDEOS.map((id) => ({ ...blankItem, title: t(`public.guide.videos.${id}.title`), body: t(`public.guide.videos.${id}.desc`) })),
      };
    case "faq": {
      const faqs = t("public.guide.faqs", { returnObjects: true });
      return {
        title: t("public.guide.faqTitle"),
        items: (Array.isArray(faqs) ? faqs : []).map((faq) => ({ ...blankItem, title: faq.q || "", body: faq.a || "" })),
      };
    }
    case "footer":
      return { title: t("layout.brand"), body: "", quote: t("layout.footer.tagline") };
    case "footer_contact":
      return { items: [{ ...blankItem, icon: "mail", title: DEFAULT_CONTACT_EMAIL }] };
    case "footer_links":
      return { items: DEFAULT_FOOTER_LINKS.map(([id, url]) => ({ ...blankItem, title: t(`layout.footer.${id}`), link_url: url })) };
    case "footer_social":
      return { items: [] };
    default:
      return {};
  }
}

// Dựng body cho POST /api/admin/landing/seed từ nội dung mặc định vi + en.
// tVi/tEn: (key) => chuỗi. keys: các mục cần lấy (mặc định tất cả).
export function buildSeedPayload(tVi, tEn, keys = LANDING_KEYS) {
  const sections = keys.map((key) => {
    const vi = buildDefaultSection(key, tVi);
    const en = buildDefaultSection(key, tEn);
    const section = { section_key: key };
    for (const field of ["tag", "title", "body", "quote"]) {
      if (vi[field] !== undefined) {
        section[`${field}_vi`] = vi[field] || "";
        section[`${field}_en`] = en[field] || "";
      }
    }
    if (vi.image_url) section.image_url = vi.image_url;
    if (Array.isArray(vi.items)) {
      section.items = vi.items.map((item, index) => {
        const other = (en.items && en.items[index]) || {};
        const out = {};
        for (const field of ["title", "body", "meta", "link_label"]) {
          out[`${field}_vi`] = item[field] || "";
          out[`${field}_en`] = other[field] || "";
        }
        if (item.icon) out.icon = item.icon;
        if (item.image_url) out.image_url = item.image_url;
        if (item.link_url) out.link_url = item.link_url;
        return out;
      });
    }
    return section;
  });
  return { sections };
}

// Tra chuỗi trong một bản dịch JSON lồng nhau theo khóa dạng "public.hero.title"; thiếu thì trả "".
export function makeTranslator(resources) {
  return (key, options) => {
    let current = resources;
    for (const part of String(key).split(".")) {
      if (current == null || typeof current !== "object") return options && options.returnObjects ? [] : "";
      current = current[part];
    }
    if (options && options.returnObjects) return current == null ? [] : current;
    return typeof current === "string" ? current : "";
  };
}
