import { Link } from "react-router-dom";
import { isExternalLink } from "./landingContent";

// Link theo đích: nội bộ dùng <Link>, ngoài mở tab mới.
export default function LandingLink({ href, className, children }) {
  const url = href.trim();
  if (isExternalLink(url)) {
    return <a className={className} href={url} target="_blank" rel="noopener noreferrer">{children}</a>;
  }
  return <Link className={className} to={url}>{children}</Link>;
}
