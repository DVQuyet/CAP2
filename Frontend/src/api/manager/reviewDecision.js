export function reviewOptions(reviewVersion, reason) {
  return {
    method: "POST",
    body: JSON.stringify({ review_version: reviewVersion, reason }),
  };
}

export function isContentChanged(error) {
  return error?.status === 409 && error.code === "CONTENT_CHANGED";
}
