import { approvalForTransaction } from "../model/clanFund.js";

// Nút Duyệt/Từ chối trên một dòng giao dịch; cả hai mở hộp xác nhận (FundApprovalModal), không gửi ngay.
export default function FundReviewButtons({ t, tx, approveLabel, setApprovalData, setShowApprovalModal }) {
  const open = (status) => (event) => {
    event.stopPropagation(); // dòng chứa nút có thể mở chi tiết khi bấm
    setApprovalData(approvalForTransaction(tx, status));
    setShowApprovalModal(true);
  };
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
      <button type="button" className="btn-approve-v3-active" onClick={open("approved")}>{approveLabel}</button>
      <button type="button" className="btn-premium btn-outline" onClick={open("rejected")}>
        {t("fund.modal.transactionDetail.reject")}
      </button>
    </div>
  );
}
