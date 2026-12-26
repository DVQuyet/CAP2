import { useMemo, useState } from "react";
import { filterMemories, getAlbumCounts, getAlbumMemories, getMemoryStats } from "../model/memoryAlbum.js";

export default function useMemoryAlbum(t, memories) {
  const [filter, setFilter] = useState("all");
  const [albumCategory, setAlbumCategory] = useState("image");
  const [carouselIndexState, setCarouselIndex] = useState(0);

  const stats = useMemo(() => getMemoryStats(memories), [memories]);

  const albumTabs = useMemo(() => ([
    { value: "image", label: t("timeCapsule.album.image"), icon: "photo_library" },
    { value: "video", label: t("timeCapsule.album.video"), icon: "video_library" },
    { value: "audio", label: t("timeCapsule.album.audio"), icon: "graphic_eq" },
    // Kỉ niệm chỉ có chữ (không ảnh/video/ghi âm) trước đây được đếm nhưng không hiện ở thẻ nào.
    { value: "text", label: t("timeCapsule.album.text"), icon: "article" },
  ]), [t]);

  const statusFilteredMemories = useMemo(() => filterMemories(memories, filter), [filter, memories]);

  const albumCounts = useMemo(() => getAlbumCounts(statusFilteredMemories), [statusFilteredMemories]);

  const visibleMemories = useMemo(() => (
    getAlbumMemories(statusFilteredMemories, albumCategory)
  ), [albumCategory, statusFilteredMemories]);

  // Đổi thẻ album hoặc bộ lọc thì về ảnh đầu (chỉnh state lúc render); chỉ số vượt danh sách thì coi như 0.
  const carouselKey = `${albumCategory}|${filter}`;
  const [carouselFor, setCarouselFor] = useState(carouselKey);
  if (carouselFor !== carouselKey) {
    setCarouselFor(carouselKey);
    setCarouselIndex(0);
  }
  const carouselIndex = carouselIndexState < visibleMemories.length ? carouselIndexState : 0;

  const showCarousel = albumCategory === "image" || albumCategory === "video";
  const currentCarouselMemory = showCarousel && visibleMemories.length ? visibleMemories[carouselIndex] : null;
  const goToPreviousMemory = () => setCarouselIndex(visibleMemories.length ? (carouselIndex - 1 + visibleMemories.length) % visibleMemories.length : 0);
  const goToNextMemory = () => setCarouselIndex(visibleMemories.length ? (carouselIndex + 1) % visibleMemories.length : 0);

  return {
    stats, albumTabs, albumCounts, albumCategory, setAlbumCategory, filter, setFilter,
    visibleMemories, showCarousel, currentCarouselMemory, carouselIndex, goToPreviousMemory, goToNextMemory,
  };
}
